from typing import Any

from shared.aws_clients import translate_recipe_fields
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
    target_lang = str(body.get("target_lang") or "hi").strip().lower()
    if target_lang not in ("hi", "en"):
        return error_response(400, "INVALID_LANGUAGE", "target_lang must be 'hi' or 'en'.")

    translations = dict(record.get("translations") or {})
    if target_lang in translations:
        return json_response(200, {"recipe_id": recipe_id, "target_lang": target_lang, "recipe": translations[target_lang], "cached": True})

    try:
        translated_recipe = translate_recipe_fields(record["recipe"], target_lang=target_lang)
    except Exception as exc:
        return error_response(500, "TRANSLATE_FAILED", f"Translation failed: {exc}")

    translations[target_lang] = translated_recipe
    store.put_recipe({**record, "translations": translations, "updated_at": utc_now_iso()})

    return json_response(
        200,
        {"recipe_id": recipe_id, "target_lang": target_lang, "recipe": translated_recipe, "cached": False},
    )
