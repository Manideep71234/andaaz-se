import json
from decimal import Decimal
from typing import Any


class _DecimalEncoder(json.JSONEncoder):
    def default(self, obj: Any) -> Any:
        if isinstance(obj, Decimal):
            if obj % 1 == 0:
                return int(obj)
            return float(obj)
        return super().default(obj)


def json_response(status_code: int, body: Any, headers: dict[str, str] | None = None) -> dict[str, Any]:
    """Build an API Gateway HTTP API v2 compatible response."""
    resp_headers = {
        "Content-Type": "application/json; charset=utf-8",
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Content-Type,Authorization,X-Session-Id",
        "Access-Control-Allow-Methods": "GET,POST,PATCH,OPTIONS",
    }
    if headers:
        resp_headers.update(headers)
    return {
        "statusCode": status_code,
        "headers": resp_headers,
        "body": json.dumps(body, cls=_DecimalEncoder, ensure_ascii=False),
    }


def error_response(status_code: int, code: str, message: str, details: Any = None) -> dict[str, Any]:
    payload: dict[str, Any] = {"error": {"code": code, "message": message}}
    if details is not None:
        payload["error"]["details"] = details
    return json_response(status_code, payload)


def parse_json_body(event: dict[str, Any]) -> dict[str, Any]:
    body = event.get("body")
    if not body:
        return {}
    if isinstance(body, dict):
        return body
    try:
        return json.loads(body)
    except json.JSONDecodeError:
        return {}


def get_session_id(event: dict[str, Any]) -> str:
    headers = event.get("headers") or {}
    for k, v in headers.items():
        if k.lower() == "x-session-id" and v:
            return str(v).strip()
    qs = event.get("queryStringParameters") or {}
    if qs.get("session_id"):
        return str(qs["session_id"]).strip()
    return "anon"
