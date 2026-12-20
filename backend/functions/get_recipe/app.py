from typing import Any

from shared.models import pick_clarify_candidates
from shared.response import error_response, json_response
from shared.storage import generate_presigned_get_url, get_store


def lambda_handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    recipe_id = (event.get("pathParameters") or {}).get("recipe_id")
    if not recipe_id:
        return error_response(400, "MISSING_RECIPE_ID", "recipe_id is required.")

    record = get_store().get_recipe(recipe_id)
    if not record:
        return error_response(404, "RECIPE_NOT_FOUND", f"Recipe '{recipe_id}' not found.")

    frames = []
    for f in record.get("frames") or []:
        f_copy = dict(f)
        if f_copy.get("s3_key"):
            f_copy["url"] = generate_presigned_get_url(f_copy["s3_key"])
        frames.append(f_copy)

    payload = {
        **record,
        "frames": frames,
        "clarify_candidates": pick_clarify_candidates(record["recipe"], max_items=2),
    }
    return json_response(200, payload)
