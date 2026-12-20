"""Local FastAPI server wrapping the exact AWS Lambda handlers for Windows/local dev."""

import os
import sys
from pathlib import Path
from typing import Any

# Ensure backend/ is on sys.path
BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault("MOCK_AWS", "true")

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
import uvicorn

from functions.clarify.app import lambda_handler as clarify_handler
from functions.get_recipe.app import lambda_handler as get_recipe_handler
from functions.get_status.app import lambda_handler as get_status_handler
from functions.get_upload_url.app import lambda_handler as get_upload_url_handler
from functions.list_recipes.app import lambda_handler as list_recipes_handler
from functions.start_pipeline.app import lambda_handler as start_pipeline_handler
from functions.translate_recipe.app import lambda_handler as translate_recipe_handler
from functions.update_recipe.app import lambda_handler as update_recipe_handler
from shared.config import MOCK_DATA_DIR, SAMPLES_DIR
from shared.storage import get_mock_media_path

app = FastAPI(title="Andaaz Se Local API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

if SAMPLES_DIR.exists():
    app.mount("/samples", StaticFiles(directory=str(SAMPLES_DIR)), name="samples")

mock_media_root = MOCK_DATA_DIR / "media"
mock_media_root.mkdir(parents=True, exist_ok=True)
app.mount("/mock-media", StaticFiles(directory=str(mock_media_root)), name="mock-media")


async def _invoke_lambda(
    handler: Any,
    request: Request,
    path_params: dict[str, str] | None = None,
) -> Response:
    raw_body = await request.body()
    event = {
        "headers": dict(request.headers),
        "queryStringParameters": dict(request.query_params),
        "pathParameters": path_params or {},
        "body": raw_body.decode("utf-8") if raw_body else "",
    }
    result = handler(event, None)
    return Response(
        content=result.get("body", "{}"),
        status_code=int(result.get("statusCode", 200)),
        media_type="application/json",
    )


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "mock_aws": os.getenv("MOCK_AWS", "true")}


@app.post("/upload-url")
async def post_upload_url(request: Request) -> Response:
    return await _invoke_lambda(get_upload_url_handler, request)


@app.put("/mock-upload/{s3_key:path}")
async def put_mock_upload(s3_key: str, request: Request) -> dict[str, Any]:
    dest = get_mock_media_path(s3_key)
    data = await request.body()
    dest.write_bytes(data)
    return {"uploaded": True, "s3_key": s3_key, "bytes": len(data)}


@app.post("/jobs/{job_id}/start")
async def post_start_pipeline(job_id: str, request: Request) -> Response:
    return await _invoke_lambda(start_pipeline_handler, request, {"job_id": job_id})


@app.get("/jobs/{job_id}/status")
async def get_job_status(job_id: str, request: Request) -> Response:
    return await _invoke_lambda(get_status_handler, request, {"job_id": job_id})


@app.get("/recipes")
async def get_recipes(request: Request) -> Response:
    return await _invoke_lambda(list_recipes_handler, request)


@app.get("/recipes/{recipe_id}")
async def get_recipe(recipe_id: str, request: Request) -> Response:
    return await _invoke_lambda(get_recipe_handler, request, {"recipe_id": recipe_id})


@app.patch("/recipes/{recipe_id}")
async def patch_recipe(recipe_id: str, request: Request) -> Response:
    return await _invoke_lambda(update_recipe_handler, request, {"recipe_id": recipe_id})


@app.post("/recipes/{recipe_id}/clarify")
async def post_clarify(recipe_id: str, request: Request) -> Response:
    return await _invoke_lambda(clarify_handler, request, {"recipe_id": recipe_id})


@app.post("/recipes/{recipe_id}/translate")
async def post_translate(recipe_id: str, request: Request) -> Response:
    return await _invoke_lambda(translate_recipe_handler, request, {"recipe_id": recipe_id})


if __name__ == "__main__":
    port = int(os.getenv("LOCAL_SERVER_PORT", "8000"))
    uvicorn.run("local_server:app", host="0.0.0.0", port=port, reload=True)
