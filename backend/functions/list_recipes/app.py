from typing import Any

from shared.response import get_session_id, json_response
from shared.storage import generate_presigned_get_url, get_store


def lambda_handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    session_id = get_session_id(event)
    records = get_store().list_recipes(session_id=session_id)

    summaries = []
    for r in records:
        recipe = r.get("recipe") or {}
        frames = r.get("frames") or []
        thumb_url = None
        if frames:
            first = frames[0]
            thumb_url = generate_presigned_get_url(first["s3_key"]) if first.get("s3_key") else first.get("url")
        low_count = sum(1 for ing in recipe.get("ingredients", []) if ing.get("confidence") == "low")
        summaries.append(
            {
                "recipe_id": r["recipe_id"],
                "title": r.get("title") or recipe.get("title", "Untitled Recipe"),
                "title_hi": r.get("title_hi"),
                "cook_name": r.get("cook_name") or recipe.get("cook_name") or "",
                "occasion": r.get("occasion") or recipe.get("occasion") or "",
                "servings": recipe.get("servings", 4),
                "prep_time_min": recipe.get("prep_time_min", 0),
                "cook_time_min": recipe.get("cook_time_min", 0),
                "source_type": r.get("source_type", "video"),
                "thumbnail_url": thumb_url,
                "low_confidence_count": low_count,
                "created_at": r.get("created_at"),
                "is_sample": r.get("session_id") == "demo",
            }
        )

    return json_response(200, {"recipes": summaries})
