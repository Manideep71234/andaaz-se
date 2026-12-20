import logging
import uuid
from typing import Any

from shared.aws_clients import invoke_llm_structure
from shared.storage import get_store, utc_now_iso

logger = logging.getLogger(__name__)
logger.setLevel(logging.INFO)


def lambda_handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    job_id = event.get("job_id")
    if not job_id:
        return {"error": "Missing job_id"}

    store = get_store()
    job = store.get_job(job_id)
    if not job:
        return {"error": f"Job {job_id} not found"}

    transcript = job.get("transcript", "")
    frames = job.get("frames") or []

    try:
        recipe, provider_used = invoke_llm_structure(transcript, frames)
        logger.info("Structured job_id=%s using llm_provider=%s", job_id, provider_used)
        recipe_id = f"rec-{uuid.uuid4().hex[:10]}"
        record = {
            "recipe_id": recipe_id,
            "job_id": job_id,
            "session_id": job.get("session_id", "anon"),
            "title": recipe["title"],
            "source_type": job.get("source_type", "video"),
            "llm_provider": provider_used,
            "transcript": transcript,
            "recipe": recipe,
            "frames": frames,
            "created_at": utc_now_iso(),
        }
        store.put_recipe(record)
        store.update_job(job_id, {"status": "DONE", "recipe_id": recipe_id, "llm_provider": provider_used})
        return {"status": "DONE", "recipe_id": recipe_id, "llm_provider": provider_used}
    except Exception as exc:
        store.update_job(job_id, {"status": "FAILED", "error_message": f"Recipe structuring failed: {exc}"})
        return {"status": "FAILED", "error": str(exc)}
