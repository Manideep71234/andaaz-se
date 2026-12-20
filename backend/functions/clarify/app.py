from typing import Any

from shared.aws_clients import invoke_bedrock_clarify
from shared.models import pick_clarify_candidates
from shared.response import error_response, json_response, parse_json_body
from shared.storage import get_store, utc_now_iso


def lambda_handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    recipe_id = (event.get("pathParameters") or {}).get("recipe_id")
    if not recipe_id:
        return error_response(400, "MISSING_RECIPE_ID", "recipe_id is required.")

    store = get_store()
    record = store.get_recipe(recipe_id)
    if not record:
        return error_response(404, "RECIPE_NOT_FOUND", f"Recipe '{recipe_id}' not found.")

    body = parse_json_body(event)
    answers = body.get("answers") or []
    if not isinstance(answers, list) or not answers:
        return error_response(400, "MISSING_ANSWERS", "Please provide at least one clarification answer.")

    try:
        updated_recipe = invoke_bedrock_clarify(record["recipe"], answers[:2])
    except Exception as exc:
        return error_response(500, "CLARIFY_FAILED", f"Could not apply clarification: {exc}")

    updated_record = {
        **record,
        "title": updated_recipe["title"],
        "recipe": updated_recipe,
        "updated_at": utc_now_iso(),
    }
    store.put_recipe(updated_record)
    return json_response(
        200,
        {
            **updated_record,
            "clarify_candidates": pick_clarify_candidates(updated_recipe, max_items=2),
        },
    )
