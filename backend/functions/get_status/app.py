from typing import Any

from shared.response import error_response, json_response
from shared.storage import get_store


def lambda_handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    job_id = (event.get("pathParameters") or {}).get("job_id")
    if not job_id:
        return error_response(400, "MISSING_JOB_ID", "job_id is required.")

    job = get_store().get_job(job_id)
    if not job:
        return error_response(404, "JOB_NOT_FOUND", f"Job '{job_id}' not found.")

    return json_response(
        200,
        {
            "job_id": job["job_id"],
            "status": job["status"],
            "source_type": job.get("source_type", "video"),
            "recipe_id": job.get("recipe_id"),
            "llm_provider": job.get("llm_provider"),
            "error_message": job.get("error_message"),
            "updated_at": job.get("updated_at"),
        },
    )
