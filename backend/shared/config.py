import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = BASE_DIR.parent
SAMPLES_DIR = REPO_ROOT / "samples"
MOCK_DATA_DIR = BASE_DIR / ".mock_data"

MOCK_AWS = os.getenv("MOCK_AWS", "true").lower() in ("1", "true", "yes")
AWS_REGION = os.getenv("AWS_REGION", "ap-southeast-2")
LLM_PROVIDER = os.getenv("LLM_PROVIDER", "gemini").strip().lower()
BEDROCK_MODEL_ID = os.getenv("BEDROCK_MODEL_ID", "apac.amazon.nova-pro-v1:0")
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODEL_ID = os.getenv("GEMINI_MODEL_ID", "gemini-3.5-flash-lite").strip()
S3_BUCKET = os.getenv("S3_BUCKET", "andaaz-se-media-dev")
DYNAMODB_TABLE = os.getenv("DYNAMODB_TABLE", "andaaz-se-table")
TRANSCRIBE_VOCAB_NAME = os.getenv("TRANSCRIBE_VOCAB_NAME", "andaaz-se-cooking-vocab")
MAX_UPLOAD_MB = int(os.getenv("MAX_UPLOAD_MB", "100"))
MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024

ALLOWED_VIDEO_EXTENSIONS = {".mp4", ".mov"}
ALLOWED_AUDIO_EXTENSIONS = {".mp3", ".wav"}
ALLOWED_EXTENSIONS = ALLOWED_VIDEO_EXTENSIONS | ALLOWED_AUDIO_EXTENSIONS

CONTENT_TYPE_MAP = {
    ".mp4": "video/mp4",
    ".mov": "video/quicktime",
    ".mp3": "audio/mpeg",
    ".wav": "audio/wav",
}
