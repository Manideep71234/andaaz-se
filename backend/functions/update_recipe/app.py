from typing import Any

from shared.models import RecipeValidationError, pick_clarify_candidates, validate_and_normalize_recipe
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
    incoming_recipe = body.get("recipe") if isinstance(body.get("recipe"), dict) else {**record["recipe"], **body}
    cook_name = body.get("cook_name", incoming_recipe.get("cook_name", record.get("cook_name", "")))
    occasion = body.get("occasion", incoming_recipe.get("occasion", record.get("occasion", "")))

    try:
        validated = validate_and_normalize_recipe(incoming_recipe)
    except RecipeValidationError as exc:
        return error_response(400, "VALIDATION_ERROR", str(exc))

    if cook_name:
        validated["cook_name"] = str(cook_name).strip()
    if occasion:
        validated["occasion"] = str(occasion).strip()

    updated_record = {
        **record,
        "title": validated["title"],
        "cook_name": str(cook_name).strip() if cook_name else "",
        "occasion": str(occasion).strip() if occasion else "",
        "recipe": validated,
        "updated_at": utc_now_iso(),
    }
    store.put_recipe(updated_record)
    return json_response(
        200,
        {
            **updated_record,
            "clarify_candidates": pick_clarify_candidates(validated, max_items=2),
        },
    )
