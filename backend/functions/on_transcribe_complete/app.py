import json
import os
from typing import Any

import boto3

from shared.aws_clients import start_transcription_job
from shared.config import AWS_REGION, S3_BUCKET
from shared.storage import get_store


def _extract_transcript_text(transcript_json: dict[str, Any]) -> str:
    transcripts = transcript_json.get("results", {}).get("transcripts", [])
    parts = [t.get("transcript", "").strip() for t in transcripts if t.get("transcript")]
    return " ".join(parts).strip()


def lambda_handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    detail = event.get("detail") or {}
    transcribe_name = detail.get("TranscriptionJobName", "")
    status = detail.get("TranscriptionJobStatus", "")
    if not transcribe_name.startswith("andaaz-se-"):
        return {"ignored": True}

    job_id = transcribe_name.removeprefix("andaaz-se-")
    store = get_store()
    job = store.get_job(job_id)
    if not job:
        return {"error": f"Job {job_id} not found"}

    if status == "FAILED":
        if not job.get("auto_language_retried"):
            # Fallback to auto language identification for Hinglish
            try:
                start_transcription_job(job_id, job["s3_key"], use_auto_language=True)
                store.update_job(job_id, {"auto_language_retried": True, "status": "TRANSCRIBING"})
                return {"retried_auto_language": True, "job_id": job_id}
            except Exception as exc:
                store.update_job(job_id, {"status": "FAILED", "error_message": f"Transcription failed: {exc}"})
                return {"status": "FAILED"}
        reason = detail.get("FailureReason") or "Amazon Transcribe could not process the audio."
        store.update_job(job_id, {"status": "FAILED", "error_message": f"Transcription failed: {reason}"})
        return {"status": "FAILED"}

    if status == "COMPLETED":
        s3 = boto3.client("s3", region_name=AWS_REGION)
        transcript_key = f"transcripts/{job_id}.json"
        try:
            obj = s3.get_object(Bucket=S3_BUCKET, Key=transcript_key)
            transcript_payload = json.loads(obj["Body"].read().decode("utf-8"))
            transcript_text = _extract_transcript_text(transcript_payload)
        except Exception as exc:
            store.update_job(job_id, {"status": "FAILED", "error_message": f"Could not read transcript: {exc}"})
            return {"status": "FAILED"}

        if not transcript_text:
            store.update_job(
                job_id,
                {
                    "status": "FAILED",
                    "error_message": "Empty transcript: no clear speech was detected in the recording.",
                },
            )
            return {"status": "FAILED"}

        store.update_job(job_id, {"status": "STRUCTURING", "transcript": transcript_text})

        fn_name = os.getenv("STRUCTURE_FUNCTION_NAME")
        if fn_name:
            lam = boto3.client("lambda", region_name=AWS_REGION)
            lam.invoke(
                FunctionName=fn_name,
                InvocationType="Event",
                Payload=json.dumps({"job_id": job_id}).encode("utf-8"),
            )
        return {"status": "STRUCTURING", "job_id": job_id}

    return {"ignored": True, "status": status}
