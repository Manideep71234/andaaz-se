import json
import threading
import time
import uuid
from typing import Any

from shared.aws_clients import extract_frames, invoke_bedrock_structure, is_audio_only, start_transcription_job
from shared.config import MOCK_AWS, SAMPLES_DIR
from shared.response import error_response, json_response, parse_json_body
from shared.storage import get_store, utc_now_iso


def _run_mock_pipeline(job_id: str, delay_sec: float = 1.2) -> None:
    store = get_store()
    try:
        job = store.get_job(job_id)
        if not job:
            return

        store.update_job(job_id, {"status": "TRANSCRIBING"})
        time.sleep(delay_sec)

        if not is_audio_only(job["s3_key"]):
            store.update_job(job_id, {"status": "EXTRACTING_FRAMES"})
            frames = extract_frames(job["s3_key"], job_id)
            time.sleep(delay_sec)
        else:
            frames = []

        store.update_job(job_id, {"status": "STRUCTURING", "frames": frames})
        time.sleep(delay_sec)

        sample_file = "tadka_dal_sample.json" if is_audio_only(job["s3_key"]) else "gajar_halwa_sample.json"
        sample = json.loads((SAMPLES_DIR / sample_file).read_text(encoding="utf-8"))
        transcript = sample["transcript"]
        recipe = invoke_bedrock_structure(transcript, frames)

        recipe_id = f"rec-{uuid.uuid4().hex[:10]}"
        record = {
            "recipe_id": recipe_id,
            "job_id": job_id,
            "session_id": job.get("session_id", "anon"),
            "title": recipe["title"],
            "source_type": job.get("source_type", "video"),
            "transcript": transcript,
            "recipe": recipe,
            "frames": frames,
            "created_at": utc_now_iso(),
        }
        store.put_recipe(record)
        store.update_job(job_id, {"status": "DONE", "recipe_id": recipe_id, "transcript": transcript})
    except Exception as exc:
        store.update_job(job_id, {"status": "FAILED", "error_message": str(exc)})


def lambda_handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    path_params = event.get("pathParameters") or {}
    job_id = path_params.get("job_id")
    if not job_id:
        return error_response(400, "MISSING_JOB_ID", "job_id is required.")

    store = get_store()
    job = store.get_job(job_id)
    if not job:
        return error_response(404, "JOB_NOT_FOUND", f"Job '{job_id}' not found.")

    body = parse_json_body(event)
    sync_mock = bool(body.get("sync_mock", False))

    if MOCK_AWS:
        if sync_mock:
            _run_mock_pipeline(job_id, delay_sec=0.0)
            updated = store.get_job(job_id)
            return json_response(200, updated)
        thread = threading.Thread(target=_run_mock_pipeline, args=(job_id,), daemon=True)
        thread.start()
        return json_response(202, {"job_id": job_id, "status": "TRANSCRIBING"})

    # Real AWS mode: extract frames (if video), then start Amazon Transcribe
    try:
        if not is_audio_only(job["s3_key"]):
            store.update_job(job_id, {"status": "EXTRACTING_FRAMES"})
            frames = extract_frames(job["s3_key"], job_id)
        else:
            frames = []

        transcribe_name = start_transcription_job(job_id, job["s3_key"], use_auto_language=False)
        store.update_job(
            job_id,
            {
                "status": "TRANSCRIBING",
                "frames": frames,
                "transcribe_job_name": transcribe_name,
                "auto_language_retried": False,
            },
        )
        return json_response(202, {"job_id": job_id, "status": "TRANSCRIBING"})
    except Exception as exc:
        store.update_job(job_id, {"status": "FAILED", "error_message": f"Failed to start pipeline: {exc}"})
        return error_response(500, "PIPELINE_START_FAILED", str(exc))
