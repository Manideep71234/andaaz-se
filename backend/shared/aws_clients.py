import base64
import json
import logging
import os
import re
import shutil
import subprocess
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

import boto3
from botocore.config import Config
from botocore.exceptions import ClientError

from shared.config import (
    ALLOWED_AUDIO_EXTENSIONS,
    AWS_REGION,
    BEDROCK_MODEL_ID,
    GEMINI_API_KEY,
    GEMINI_MODEL_ID,
    LLM_PROVIDER,
    MOCK_AWS,
    SAMPLES_DIR,
    S3_BUCKET,
    TRANSCRIBE_VOCAB_NAME,
)
from shared.models import RecipeValidationError, validate_and_normalize_recipe
from shared.prompts import CLARIFY_SYSTEM_PROMPT, COOKING_VOCABULARY, RECIPE_SYSTEM_PROMPT
from shared.storage import generate_presigned_get_url, get_mock_media_path

logger = logging.getLogger(__name__)
logger.setLevel(logging.INFO)


def create_presigned_upload_url(s3_key: str, content_type: str, expires_in: int = 900) -> str:
    if MOCK_AWS:
        return f"/mock-upload/{s3_key}"
    s3 = boto3.client(
        "s3",
        region_name=AWS_REGION,
        endpoint_url=f"https://s3.{AWS_REGION}.amazonaws.com",
        config=Config(signature_version="s3v4", s3={"addressing_style": "virtual"}),
    )
    return s3.generate_presigned_url(
        "put_object",
        Params={"Bucket": S3_BUCKET, "Key": s3_key, "ContentType": content_type},
        ExpiresIn=expires_in,
    )


def ensure_custom_vocabulary() -> str | None:
    """Create the custom Hindi/Hinglish culinary vocabulary in Amazon Transcribe if missing.

    Only returns the vocabulary name once VocabularyState == 'READY' so jobs don't fail while PENDING.
    """
    if MOCK_AWS:
        return TRANSCRIBE_VOCAB_NAME
    client = boto3.client("transcribe", region_name=AWS_REGION)
    try:
        resp = client.get_vocabulary(VocabularyName=TRANSCRIBE_VOCAB_NAME)
        return TRANSCRIBE_VOCAB_NAME if resp.get("VocabularyState") == "READY" else None
    except ClientError as exc:
        if exc.response.get("Error", {}).get("Code") != "BadRequestException":
            return None

    try:
        client.create_vocabulary(
            VocabularyName=TRANSCRIBE_VOCAB_NAME,
            LanguageCode="hi-IN",
            Phrases=COOKING_VOCABULARY,
        )
    except ClientError:
        pass
    return None


def start_transcription_job(job_id: str, s3_key: str, use_auto_language: bool = False) -> str:
    """Start an Amazon Transcribe job for hi-IN (or auto Hinglish hi-IN/en-IN fallback)."""
    transcribe_job_name = f"andaaz-se-{job_id}"
    if MOCK_AWS:
        return transcribe_job_name

    client = boto3.client("transcribe", region_name=AWS_REGION)
    media_uri = f"s3://{S3_BUCKET}/{s3_key}"
    params: dict[str, Any] = {
        "TranscriptionJobName": transcribe_job_name,
        "Media": {"MediaFileUri": media_uri},
        "OutputBucketName": S3_BUCKET,
        "OutputKey": f"transcripts/{job_id}.json",
    }
    if use_auto_language:
        params["IdentifyLanguage"] = True
        params["LanguageOptions"] = ["hi-IN", "en-IN"]
    else:
        params["LanguageCode"] = "hi-IN"
        vocab = ensure_custom_vocabulary()
        if vocab:
            params["Settings"] = {"VocabularyName": vocab}

    client.start_transcription_job(**params)
    return transcribe_job_name


def is_audio_only(filename_or_key: str) -> bool:
    ext = Path(filename_or_key).suffix.lower()
    return ext in ALLOWED_AUDIO_EXTENSIONS


def extract_frames(s3_key: str, job_id: str, num_frames: int = 5) -> list[dict[str, Any]]:
    """Extract 4-6 evenly spaced frames from video using ffmpeg; skip gracefully for audio-only."""
    if is_audio_only(s3_key):
        return []

    if MOCK_AWS:
        # Use local ffmpeg if present and file exists; otherwise return sample frames for smooth demo
        local_src = get_mock_media_path(s3_key)
        ffmpeg_bin = shutil.which("ffmpeg")
        if ffmpeg_bin and local_src.exists() and local_src.stat().st_size > 1024:
            extracted = _run_ffmpeg_extract(local_src, job_id, num_frames)
            if extracted:
                return extracted
        sample = json.loads((SAMPLES_DIR / "gajar_halwa_sample.json").read_text(encoding="utf-8"))
        return sample.get("frames", [])

    # Real AWS mode: download video from S3 to /tmp, extract frames, upload to S3
    ffmpeg_bin = shutil.which("ffmpeg") or "/opt/bin/ffmpeg"
    if not Path(ffmpeg_bin).exists() and not shutil.which("ffmpeg"):
        # Gracefully skip if ffmpeg layer is not attached
        return []

    s3 = boto3.client("s3", region_name=AWS_REGION)
    with tempfile.TemporaryDirectory() as tmpdir:
        local_video = Path(tmpdir) / Path(s3_key).name
        s3.download_file(S3_BUCKET, s3_key, str(local_video))
        frames = _run_ffmpeg_extract(local_video, job_id, num_frames, ffmpeg_bin=ffmpeg_bin, upload_to_s3=True)
        return frames


def _run_ffmpeg_extract(
    video_path: Path,
    job_id: str,
    num_frames: int = 5,
    ffmpeg_bin: str | None = None,
    upload_to_s3: bool = False,
) -> list[dict[str, Any]]:
    ffmpeg_exe = ffmpeg_bin or shutil.which("ffmpeg")
    if not ffmpeg_exe:
        return []

    ffprobe_exe = shutil.which("ffprobe") or ffmpeg_exe.replace("ffmpeg", "ffprobe")
    duration = 60.0
    try:
        probe = subprocess.run(
            [
                ffprobe_exe,
                "-v",
                "error",
                "-show_entries",
                "format=duration",
                "-of",
                "default=noprint_wrappers=1:nokey=1",
                str(video_path),
            ],
            capture_output=True,
            text=True,
            timeout=15,
            check=False,
        )
        if probe.returncode == 0 and probe.stdout.strip():
            duration = max(5.0, float(probe.stdout.strip()))
    except Exception:
        duration = 60.0

    frames: list[dict[str, Any]] = []
    s3 = boto3.client("s3", region_name=AWS_REGION) if upload_to_s3 else None

    with tempfile.TemporaryDirectory() as outdir:
        for idx in range(num_frames):
            ts = round(duration * (idx + 1) / (num_frames + 1), 1)
            out_file = Path(outdir) / f"frame_{idx}.jpg"
            cmd = [
                ffmpeg_exe,
                "-y",
                "-ss",
                str(ts),
                "-i",
                str(video_path),
                "-frames:v",
                "1",
                "-vf",
                "scale=640:-1",
                "-q:v",
                "4",
                str(out_file),
            ]
            res = subprocess.run(cmd, capture_output=True, timeout=20, check=False)
            if res.returncode == 0 and out_file.exists():
                frame_key = f"frames/{job_id}/frame_{idx}.jpg"
                if upload_to_s3 and s3 is not None:
                    s3.upload_file(
                        str(out_file),
                        S3_BUCKET,
                        frame_key,
                        ExtraArgs={"ContentType": "image/jpeg"},
                    )
                else:
                    dest = get_mock_media_path(frame_key)
                    shutil.copyfile(out_file, dest)
                frames.append(
                    {
                        "index": idx,
                        "timestamp_sec": int(ts),
                        "caption": f"Frame {idx + 1} at {int(ts)}s",
                        "s3_key": frame_key,
                        "url": generate_presigned_get_url(frame_key),
                    }
                )
    return frames


def load_frame_bytes(frames: list[dict[str, Any]]) -> list[bytes]:
    """Load JPEG bytes for Bedrock multimodal input (returns empty list for SVG/sample frames)."""
    if MOCK_AWS:
        return []
    s3 = boto3.client("s3", region_name=AWS_REGION)
    result: list[bytes] = []
    for f in frames[:6]:
        key = f.get("s3_key")
        if not key or not key.lower().endswith((".jpg", ".jpeg", ".png")):
            continue
        try:
            obj = s3.get_object(Bucket=S3_BUCKET, Key=key)
            result.append(obj["Body"].read())
        except Exception:
            continue
    return result


def _converse_with_backoff(bedrock_client: Any, payload: dict[str, Any], max_attempts: int = 3) -> str:
    delay = 1.5
    last_err: Exception | None = None
    for attempt in range(max_attempts):
        try:
            resp = bedrock_client.converse(**payload)
            content_blocks = resp.get("output", {}).get("message", {}).get("content", [])
            texts = [b["text"] for b in content_blocks if "text" in b]
            return "\n".join(texts).strip()
        except ClientError as exc:
            last_err = exc
            code = exc.response.get("Error", {}).get("Code", "")
            if code in ("ThrottlingException", "ServiceUnavailableException", "ModelTimeoutException") and attempt < max_attempts - 1:
                time.sleep(delay)
                delay *= 2
                continue
            raise
    raise RuntimeError(f"Bedrock converse failed: {last_err}")


def _gemini_recipe_schema(include_nutrition: bool = True) -> dict[str, Any]:
    ing_props: dict[str, Any] = {
        "name": {"type": "STRING"},
        "original_phrase": {"type": "STRING"},
        "quantity": {"type": "NUMBER"},
        "unit": {"type": "STRING"},
        "grams_estimate": {"type": "NUMBER"},
        "confidence": {"type": "STRING", "enum": ["high", "medium", "low"]},
        "note": {"type": "STRING"},
    }
    ing_req = ["name", "original_phrase", "quantity", "unit", "grams_estimate", "confidence", "note"]
    if include_nutrition:
        ing_props["nutrition"] = {
            "type": "OBJECT",
            "properties": {
                "calories_kcal": {"type": "NUMBER"},
                "protein_g": {"type": "NUMBER"},
                "carbs_g": {"type": "NUMBER"},
                "fat_g": {"type": "NUMBER"},
            },
            "required": ["calories_kcal", "protein_g", "carbs_g", "fat_g"],
        }
        ing_req.append("nutrition")

    return {
        "type": "OBJECT",
        "properties": {
            "title": {"type": "STRING"},
            "servings": {"type": "INTEGER"},
            "prep_time_min": {"type": "INTEGER"},
            "cook_time_min": {"type": "INTEGER"},
            "ingredients": {
                "type": "ARRAY",
                "items": {"type": "OBJECT", "properties": ing_props, "required": ing_req},
            },
            "steps": {
                "type": "ARRAY",
                "items": {
                    "type": "OBJECT",
                    "properties": {
                        "n": {"type": "INTEGER"},
                        "instruction": {"type": "STRING"},
                        "duration_min": {"type": "NUMBER"},
                        "visual_cue": {"type": "STRING"},
                        "frame_index": {"type": "INTEGER"},
                    },
                    "required": ["n", "instruction", "duration_min", "visual_cue"],
                },
            },
            "tips": {"type": "ARRAY", "items": {"type": "STRING"}},
        },
        "required": ["title", "servings", "prep_time_min", "cook_time_min", "ingredients", "steps", "tips"],
    }


def _gemini_converse_with_backoff(
    system_prompt: str,
    user_text: str,
    image_bytes_list: list[bytes] | None = None,
    temperature: float = 0.2,
    max_attempts: int = 3,
    response_schema: dict[str, Any] | None = None,
) -> str:
    api_key = os.getenv("GEMINI_API_KEY", GEMINI_API_KEY).strip()
    model_id = os.getenv("GEMINI_MODEL_ID", GEMINI_MODEL_ID).strip() or "gemini-2.5-flash"
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY is not configured.")

    parts: list[dict[str, Any]] = [{"text": user_text}]
    for img_bytes in image_bytes_list or []:
        parts.append(
            {
                "inlineData": {
                    "mimeType": "image/jpeg",
                    "data": base64.b64encode(img_bytes).decode("ascii"),
                }
            }
        )

    gen_cfg: dict[str, Any] = {
        "temperature": temperature,
        "maxOutputTokens": 8192,
        "responseMimeType": "application/json",
    }
    if response_schema is not None:
        gen_cfg["responseSchema"] = response_schema

    body = {
        "systemInstruction": {"parts": [{"text": system_prompt}]},
        "contents": [{"role": "user", "parts": parts}],
        "generationConfig": gen_cfg,
    }
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_id}:generateContent?key={api_key}"
    data = json.dumps(body).encode("utf-8")

    delay = 1.5
    last_err: Exception | None = None
    for attempt in range(max_attempts):
        req = urllib.request.Request(
            url,
            data=data,
            method="POST",
            headers={"Content-Type": "application/json"},
        )
        try:
            with urllib.request.urlopen(req, timeout=60) as resp:
                payload = json.loads(resp.read().decode("utf-8"))
            candidates = payload.get("candidates") or []
            if not candidates:
                raise RuntimeError(f"Gemini returned no candidates: {payload}")
            finish_reason = candidates[0].get("finishReason", "UNKNOWN")
            logger.info("Gemini finishReason=%s model=%s", finish_reason, model_id)
            out_parts = candidates[0].get("content", {}).get("parts", [])
            text = "\n".join(p.get("text", "") for p in out_parts if p.get("text")).strip()
            if finish_reason == "MAX_TOKENS":
                raise RecipeValidationError("Gemini output truncated at MAX_TOKENS.")
            return text
        except urllib.error.HTTPError as exc:
            err_body = exc.read().decode("utf-8", errors="ignore")
            last_err = RuntimeError(f"Gemini HTTP {exc.code}: {err_body}")
            if exc.code in (429, 500, 503) and attempt < max_attempts - 1:
                time.sleep(delay)
                delay *= 2
                continue
            raise last_err from exc
        except urllib.error.URLError as exc:
            last_err = exc
            if attempt < max_attempts - 1:
                time.sleep(delay)
                delay *= 2
                continue
            raise
    raise RuntimeError(f"Gemini request failed: {last_err}")


def _is_bedrock_blocked_error(exc: ClientError) -> bool:
    code = exc.response.get("Error", {}).get("Code", "")
    msg = exc.response.get("Error", {}).get("Message", "")
    return code in ("ValidationException", "AccessDeniedException", "AccessDenied") or (
        "operation not allowed" in msg.lower()
    )


def _structure_via_bedrock(transcript: str, image_bytes_list: list[bytes]) -> dict[str, Any]:
    bedrock = boto3.client("bedrock-runtime", region_name=AWS_REGION)
    user_content: list[dict[str, Any]] = [
        {
            "text": (
                f"Here is the Hindi/Hinglish cooking narration transcript:\n\n"
                f"{transcript}\n\n"
                f"Number of attached video frames: {len(image_bytes_list)}. "
                f"Return ONLY the strict recipe JSON."
            )
        }
    ]
    for img_bytes in image_bytes_list:
        user_content.append({"image": {"format": "jpeg", "source": {"bytes": img_bytes}}})

    base_payload: dict[str, Any] = {
        "modelId": BEDROCK_MODEL_ID,
        "system": [{"text": RECIPE_SYSTEM_PROMPT}],
        "messages": [{"role": "user", "content": user_content}],
        "inferenceConfig": {"temperature": 0.2, "maxTokens": 2500},
    }

    raw_text = _converse_with_backoff(bedrock, base_payload)
    try:
        return validate_and_normalize_recipe(raw_text)
    except RecipeValidationError as first_err:
        repair_payload = {
            "modelId": BEDROCK_MODEL_ID,
            "system": [{"text": RECIPE_SYSTEM_PROMPT}],
            "messages": [
                {"role": "user", "content": user_content},
                {"role": "assistant", "content": [{"text": raw_text}]},
                {
                    "role": "user",
                    "content": [
                        {
                            "text": (
                                f"Your previous output failed JSON schema validation: {first_err}. "
                                f"Return ONLY valid JSON matching the exact schema, with no extra text."
                            )
                        }
                    ],
                },
            ],
            "inferenceConfig": {"temperature": 0.1, "maxTokens": 2500},
        }
        repaired_text = _converse_with_backoff(bedrock, repair_payload)
        return validate_and_normalize_recipe(repaired_text)


def _structure_via_gemini(transcript: str, image_bytes_list: list[bytes]) -> dict[str, Any]:
    prompt_text = (
        f"Here is the Hindi/Hinglish cooking narration transcript:\n\n"
        f"{transcript}\n\n"
        f"Number of attached video frames: {len(image_bytes_list)}. "
        f"Return ONLY the strict recipe JSON."
    )
    full_schema = _gemini_recipe_schema(include_nutrition=True)
    try:
        raw_text = _gemini_converse_with_backoff(
            RECIPE_SYSTEM_PROMPT,
            prompt_text,
            image_bytes_list,
            temperature=0.2,
            response_schema=full_schema,
        )
        return validate_and_normalize_recipe(raw_text)
    except RecipeValidationError as first_err:
        logger.warning("Gemini attempt 1 failed (%s); retrying shorter JSON", first_err)
        shorter_prompt = (
            f"{prompt_text}\n\n"
            f"IMPORTANT: Return shorter, valid JSON. Keep notes under 8 words, "
            f"steps concise (max 10 steps), and tips max 3. Previous error: {first_err}"
        )
        try:
            repaired = _gemini_converse_with_backoff(
                RECIPE_SYSTEM_PROMPT,
                shorter_prompt,
                image_bytes_list,
                temperature=0.1,
                response_schema=full_schema,
            )
            return validate_and_normalize_recipe(repaired)
        except RecipeValidationError as second_err:
            logger.warning("Gemini attempt 2 failed (%s); retrying without nutrition", second_err)
            no_nut_prompt = (
                f"{prompt_text}\n\n"
                f"IMPORTANT: Return valid JSON WITHOUT any nutrition fields so it is compact. "
                f"Keep notes short and max 10 concise steps."
            )
            no_nut_raw = _gemini_converse_with_backoff(
                RECIPE_SYSTEM_PROMPT,
                no_nut_prompt,
                image_bytes_list,
                temperature=0.1,
                response_schema=_gemini_recipe_schema(include_nutrition=False),
            )
            return validate_and_normalize_recipe(no_nut_raw, allow_missing_nutrition=True)


def invoke_llm_structure(transcript: str, frames: list[dict[str, Any]]) -> tuple[dict[str, Any], str]:
    """Structure transcript + optional frames into validated recipe JSON, returning (recipe, provider_used)."""
    if not transcript or not transcript.strip():
        raise ValueError("Transcript is empty; cannot structure recipe.")

    if MOCK_AWS:
        sample_file = "tadka_dal_sample.json" if "dal" in transcript.lower() else "gajar_halwa_sample.json"
        sample = json.loads((SAMPLES_DIR / sample_file).read_text(encoding="utf-8"))
        logger.info("LLM provider used: mock")
        return validate_and_normalize_recipe(sample["recipe"]), "mock"

    image_bytes_list = load_frame_bytes(frames)
    provider = os.getenv("LLM_PROVIDER", LLM_PROVIDER).strip().lower() or "bedrock"

    if provider == "gemini":
        recipe = _structure_via_gemini(transcript, image_bytes_list)
        logger.info("LLM provider used: gemini")
        return recipe, "gemini"

    try:
        recipe = _structure_via_bedrock(transcript, image_bytes_list)
        logger.info("LLM provider used: bedrock")
        return recipe, "bedrock"
    except ClientError as exc:
        if _is_bedrock_blocked_error(exc) and os.getenv("GEMINI_API_KEY", GEMINI_API_KEY).strip():
            logger.warning("Bedrock blocked (%s); falling back to gemini", exc.response.get("Error", {}).get("Code"))
            recipe = _structure_via_gemini(transcript, image_bytes_list)
            logger.info("LLM provider used: gemini (fallback from bedrock)")
            return recipe, "gemini-fallback"
        raise


def invoke_bedrock_structure(transcript: str, frames: list[dict[str, Any]]) -> dict[str, Any]:
    recipe, _ = invoke_llm_structure(transcript, frames)
    return recipe


def invoke_bedrock_clarify(recipe: dict[str, Any], answers: list[dict[str, str]]) -> dict[str, Any]:
    """Re-run structuring/update for 1-2 low-confidence ingredients using user clarifications."""
    if MOCK_AWS:
        updated = json.loads(json.dumps(recipe))
        answer_map = {a["ingredient_name"].strip().lower(): a["answer"].strip() for a in answers if a.get("answer")}
        for ing in updated.get("ingredients", []):
            key = ing["name"].strip().lower()
            if key in answer_map:
                ans = answer_map[key]
                parts = ans.split()
                try:
                    num = float(parts[0])
                    ing["quantity"] = num
                    if len(parts) > 1:
                        ing["unit"] = " ".join(parts[1:])
                except (ValueError, IndexError):
                    pass
                ing["confidence"] = "high"
                ing["note"] = f"Clarified by cook: {ans}"
        return validate_and_normalize_recipe(updated)

    prompt_text = (
        f"Current recipe JSON:\n{json.dumps(recipe, ensure_ascii=False)}\n\n"
        f"User clarifications:\n{json.dumps(answers, ensure_ascii=False)}\n\n"
        f"Return the updated recipe JSON only."
    )
    provider = os.getenv("LLM_PROVIDER", LLM_PROVIDER).strip().lower() or "bedrock"
    if provider == "gemini":
        raw_text = _gemini_converse_with_backoff(CLARIFY_SYSTEM_PROMPT, prompt_text, temperature=0.1)
        logger.info("Clarify LLM provider used: gemini")
        return validate_and_normalize_recipe(raw_text)

    bedrock = boto3.client("bedrock-runtime", region_name=AWS_REGION)
    payload = {
        "modelId": BEDROCK_MODEL_ID,
        "system": [{"text": CLARIFY_SYSTEM_PROMPT}],
        "messages": [{"role": "user", "content": [{"text": prompt_text}]}],
        "inferenceConfig": {"temperature": 0.1, "maxTokens": 2500},
    }
    try:
        raw_text = _converse_with_backoff(bedrock, payload)
        logger.info("Clarify LLM provider used: bedrock")
        return validate_and_normalize_recipe(raw_text)
    except ClientError as exc:
        if _is_bedrock_blocked_error(exc) and os.getenv("GEMINI_API_KEY", GEMINI_API_KEY).strip():
            logger.warning("Bedrock clarify blocked; falling back to gemini")
            raw_text = _gemini_converse_with_backoff(CLARIFY_SYSTEM_PROMPT, prompt_text, temperature=0.1)
            logger.info("Clarify LLM provider used: gemini (fallback from bedrock)")
            return validate_and_normalize_recipe(raw_text)
        raise


_DEVANAGARI_RE = re.compile(r"[\u0900-\u097F]")


def contains_devanagari(text: str) -> bool:
    """Return True if text contains Devanagari script characters."""
    return bool(text and _DEVANAGARI_RE.search(text))


def translate_text(text: str, source_lang: str, target_lang: str, translate_client: Any = None) -> str:
    """Translate text using Amazon Translate.

    For hi -> en, only translates Devanagari text; romanized Hinglish is left untouched.
    """
    cleaned = (text or "").strip()
    if not cleaned:
        return text
    if source_lang == target_lang:
        return text
    if source_lang == "hi" and target_lang == "en" and not contains_devanagari(cleaned):
        return text

    if MOCK_AWS:
        if target_lang == "hi":
            return f"[HI] {cleaned}"
        return cleaned

    client = translate_client or boto3.client("translate", region_name=AWS_REGION)
    resp = client.translate_text(
        Text=cleaned,
        SourceLanguageCode=source_lang,
        TargetLanguageCode=target_lang,
    )
    return resp["TranslatedText"]


def translate_recipe_fields(recipe: dict[str, Any], target_lang: str = "hi") -> dict[str, Any]:
    """Translate structured recipe fields between English ('en') and Hindi ('hi').

    - Always keeps 'original_phrase' untouched.
    - For 'hi' -> 'en', only translates Devanagari text (romanized Hinglish is preserved).
    """
    if target_lang not in ("hi", "en"):
        raise ValueError("target_lang must be 'hi' or 'en'")

    source_lang = "en" if target_lang == "hi" else "hi"
    client = None if MOCK_AWS else boto3.client("translate", region_name=AWS_REGION)
    translated = json.loads(json.dumps(recipe))

    translated["title"] = translate_text(translated.get("title", ""), source_lang, target_lang, client)

    for ing in translated.get("ingredients", []):
        ing["name"] = translate_text(ing.get("name", ""), source_lang, target_lang, client)
        ing["unit"] = translate_text(ing.get("unit", ""), source_lang, target_lang, client)
        if ing.get("note"):
            ing["note"] = translate_text(ing["note"], source_lang, target_lang, client)
        # Keep original_phrase untouched

    for step in translated.get("steps", []):
        step["instruction"] = translate_text(step.get("instruction", ""), source_lang, target_lang, client)
        if step.get("visual_cue"):
            step["visual_cue"] = translate_text(step["visual_cue"], source_lang, target_lang, client)

    translated["tips"] = [
        translate_text(tip, source_lang, target_lang, client) for tip in translated.get("tips", [])
    ]
    return translated
