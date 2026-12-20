import uuid
from pathlib import Path
from typing import Any

from shared.aws_clients import create_presigned_upload_url, is_audio_only
from shared.config import ALLOWED_EXTENSIONS, CONTENT_TYPE_MAP, MAX_UPLOAD_BYTES, MAX_UPLOAD_MB
from shared.response import error_response, get_session_id, json_response, parse_json_body
from shared.storage import get_store, utc_now_iso


def lambda_handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    body = parse_json_body(event)
    filename = str(body.get("filename") or "").strip()
    if not filename:
        return error_response(400, "MISSING_FILENAME", "Please provide a filename.")

    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        return error_response(
            415,
            "UNSUPPORTED_FILE",
            f"Unsupported file format '{ext or 'unknown'}'. Please upload MP4, MOV, MP3, or WAV.",
        )

    size_bytes = body.get("size_bytes")
    if size_bytes is not None:
        try:
            size_int = int(size_bytes)
        except (TypeError, ValueError):
            return error_response(400, "INVALID_SIZE", "Invalid file size.")
        if size_int > MAX_UPLOAD_BYTES:
            return error_response(
                413,
                "FILE_TOO_LARGE",
                f"File exceeds {MAX_UPLOAD_MB} MB limit. Please trim or compress your clip.",
            )

    content_type = str(body.get("content_type") or CONTENT_TYPE_MAP.get(ext, "application/octet-stream"))
    session_id = get_session_id(event)
    job_id = uuid.uuid4().hex[:12]
    s3_key = f"uploads/{session_id}/{job_id}{ext}"

    upload_url = create_presigned_upload_url(s3_key, content_type)
    now = utc_now_iso()
    job = {
        "job_id": job_id,
        "session_id": session_id,
        "filename": filename,
        "s3_key": s3_key,
        "content_type": content_type,
        "source_type": "audio" if is_audio_only(filename) else "video",
        "status": "UPLOADED",
        "created_at": now,
        "updated_at": now,
    }
    get_store().put_job(job)

    return json_response(
        200,
        {
            "job_id": job_id,
            "upload_url": upload_url,
            "s3_key": s3_key,
            "content_type": content_type,
            "source_type": job["source_type"],
        },
    )
