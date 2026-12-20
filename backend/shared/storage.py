import json
import threading
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path
from typing import Any

import boto3
from boto3.dynamodb.conditions import Key
from botocore.config import Config

from shared.config import AWS_REGION, DYNAMODB_TABLE, MOCK_AWS, MOCK_DATA_DIR, SAMPLES_DIR, S3_BUCKET

_LOCK = threading.Lock()


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _to_dynamodb_safe(obj: Any) -> Any:
    if isinstance(obj, float):
        return Decimal(str(obj))
    if isinstance(obj, dict):
        return {k: _to_dynamodb_safe(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_to_dynamodb_safe(v) for v in obj]
    return obj


def _from_dynamodb(obj: Any) -> Any:
    if isinstance(obj, Decimal):
        return int(obj) if obj % 1 == 0 else float(obj)
    if isinstance(obj, dict):
        return {k: _from_dynamodb(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_from_dynamodb(v) for v in obj]
    return obj


class _LocalMockStore:
    """Thread-safe JSON-backed local store for MOCK_AWS=true."""

    def __init__(self, root: Path) -> None:
        self.root = root
        self.jobs_dir = root / "jobs"
        self.recipes_dir = root / "recipes"
        self.media_dir = root / "media"
        for d in (self.jobs_dir, self.recipes_dir, self.media_dir):
            d.mkdir(parents=True, exist_ok=True)
        self._seed_samples_if_empty()

    def _seed_samples_if_empty(self) -> None:
        if any(self.recipes_dir.glob("*.json")):
            return
        for sample_file in SAMPLES_DIR.glob("*_sample.json"):
            data = json.loads(sample_file.read_text(encoding="utf-8"))
            rid = data["recipe_id"]
            (self.recipes_dir / f"{rid}.json").write_text(
                json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8"
            )

    def put_job(self, job: dict[str, Any]) -> None:
        with _LOCK:
            (self.jobs_dir / f"{job['job_id']}.json").write_text(
                json.dumps(job, indent=2, ensure_ascii=False), encoding="utf-8"
            )

    def get_job(self, job_id: str) -> dict[str, Any] | None:
        p = self.jobs_dir / f"{job_id}.json"
        if not p.exists():
            return None
        return json.loads(p.read_text(encoding="utf-8"))

    def update_job(self, job_id: str, updates: dict[str, Any]) -> dict[str, Any] | None:
        with _LOCK:
            job = self.get_job(job_id)
            if not job:
                return None
            job.update(updates)
            job["updated_at"] = utc_now_iso()
            (self.jobs_dir / f"{job_id}.json").write_text(
                json.dumps(job, indent=2, ensure_ascii=False), encoding="utf-8"
            )
            return job

    def put_recipe(self, record: dict[str, Any]) -> None:
        with _LOCK:
            (self.recipes_dir / f"{record['recipe_id']}.json").write_text(
                json.dumps(record, indent=2, ensure_ascii=False), encoding="utf-8"
            )

    def get_recipe(self, recipe_id: str) -> dict[str, Any] | None:
        p = self.recipes_dir / f"{recipe_id}.json"
        if not p.exists():
            return None
        return json.loads(p.read_text(encoding="utf-8"))

    def list_recipes(self, session_id: str | None = None) -> list[dict[str, Any]]:
        items: list[dict[str, Any]] = []
        for p in self.recipes_dir.glob("*.json"):
            data = json.loads(p.read_text(encoding="utf-8"))
            if session_id and data.get("session_id") not in (session_id, "demo"):
                continue
            items.append(data)
        items.sort(key=lambda x: x.get("created_at", ""), reverse=True)
        return items


class _DynamoStore:
    def __init__(self) -> None:
        self._table = boto3.resource("dynamodb", region_name=AWS_REGION).Table(DYNAMODB_TABLE)

    def put_job(self, job: dict[str, Any]) -> None:
        item = {
            "PK": f"JOB#{job['job_id']}",
            "SK": "META",
            **_to_dynamodb_safe(job),
        }
        self._table.put_item(Item=item)

    def get_job(self, job_id: str) -> dict[str, Any] | None:
        resp = self._table.get_item(Key={"PK": f"JOB#{job_id}", "SK": "META"})
        item = resp.get("Item")
        return _from_dynamodb(item) if item else None

    def update_job(self, job_id: str, updates: dict[str, Any]) -> dict[str, Any] | None:
        updates = {**updates, "updated_at": utc_now_iso()}
        expr_parts = []
        names: dict[str, str] = {}
        values: dict[str, Any] = {}
        for i, (k, v) in enumerate(updates.items()):
            nk = f"#k{i}"
            vk = f":v{i}"
            names[nk] = k
            values[vk] = _to_dynamodb_safe(v)
            expr_parts.append(f"{nk} = {vk}")
        resp = self._table.update_item(
            Key={"PK": f"JOB#{job_id}", "SK": "META"},
            UpdateExpression="SET " + ", ".join(expr_parts),
            ExpressionAttributeNames=names,
            ExpressionAttributeValues=values,
            ReturnValues="ALL_NEW",
        )
        return _from_dynamodb(resp.get("Attributes"))

    def put_recipe(self, record: dict[str, Any]) -> None:
        sid = record.get("session_id") or "anon"
        created = record.get("created_at") or utc_now_iso()
        item = {
            "PK": f"RECIPE#{record['recipe_id']}",
            "SK": "META",
            "GSI1PK": f"SESSION#{sid}",
            "GSI1SK": f"{created}#{record['recipe_id']}",
            **_to_dynamodb_safe(record),
        }
        self._table.put_item(Item=item)

    def get_recipe(self, recipe_id: str) -> dict[str, Any] | None:
        resp = self._table.get_item(Key={"PK": f"RECIPE#{recipe_id}", "SK": "META"})
        item = resp.get("Item")
        return _from_dynamodb(item) if item else None

    def list_recipes(self, session_id: str | None = None) -> list[dict[str, Any]]:
        results: list[dict[str, Any]] = []
        keys_to_query = [f"SESSION#{session_id}"] if session_id else []
        if "SESSION#demo" not in keys_to_query:
            keys_to_query.append("SESSION#demo")
        for gsi_pk in keys_to_query:
            resp = self._table.query(
                IndexName="GSI1",
                KeyConditionExpression=Key("GSI1PK").eq(gsi_pk),
                ScanIndexForward=False,
                Limit=25,
            )
            for item in resp.get("Items", []):
                results.append(_from_dynamodb(item))
        results.sort(key=lambda x: x.get("created_at", ""), reverse=True)
        return results


_STORE = _LocalMockStore(MOCK_DATA_DIR) if MOCK_AWS else _DynamoStore()


def get_store() -> _LocalMockStore | _DynamoStore:
    return _STORE


def get_mock_media_path(s3_key: str) -> Path:
    safe_rel = s3_key.lstrip("/").replace("..", "")
    dest = MOCK_DATA_DIR / "media" / safe_rel
    dest.parent.mkdir(parents=True, exist_ok=True)
    return dest


def generate_presigned_get_url(s3_key: str, expires_in: int = 3600) -> str:
    if MOCK_AWS:
        if s3_key.startswith("/samples/"):
            return s3_key
        return f"/mock-media/{s3_key}"
    s3 = boto3.client(
        "s3",
        region_name=AWS_REGION,
        endpoint_url=f"https://s3.{AWS_REGION}.amazonaws.com",
        config=Config(signature_version="s3v4", s3={"addressing_style": "virtual"}),
    )
    return s3.generate_presigned_url(
        "get_object",
        Params={"Bucket": S3_BUCKET, "Key": s3_key},
        ExpiresIn=expires_in,
    )
