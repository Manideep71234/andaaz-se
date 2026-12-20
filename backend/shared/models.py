import copy
import json
import re
from typing import Any

VALID_CONFIDENCE = {"high", "medium", "low"}


class RecipeValidationError(ValueError):
    """Raised when LLM output fails recipe JSON schema validation."""


def _repair_truncated_json(text: str) -> dict[str, Any] | None:
    """Attempt lenient repair on slightly malformed or truncated JSON (e.g. trailing commas, unclosed brackets)."""
    cleaned = re.sub(r",\s*([}\]])", r"\1", text.strip())
    try:
        parsed = json.loads(cleaned)
        if isinstance(parsed, dict):
            return parsed
    except json.JSONDecodeError:
        pass

    start = cleaned.find("{")
    if start == -1:
        return None
    candidate = cleaned[start:]

    # Trim back to last complete object/value boundary and close remaining open braces/brackets
    for cut in (candidate.rfind("}"), candidate.rfind("]"), candidate.rfind(",")):
        if cut <= 0:
            continue
        snippet = candidate[: cut + (0 if candidate[cut] == "," else 1)].rstrip()
        snippet = re.sub(r",\s*$", "", snippet)
        stack: list[str] = []
        in_str = False
        escape = False
        for ch in snippet:
            if escape:
                escape = False
                continue
            if ch == "\\" and in_str:
                escape = True
                continue
            if ch == '"':
                in_str = not in_str
                continue
            if in_str:
                continue
            if ch in ("{", "["):
                stack.append("}" if ch == "{" else "]")
            elif ch in ("}", "]") and stack and stack[-1] == ch:
                stack.pop()
        if in_str:
            continue
        repaired = snippet + "".join(reversed(stack))
        repaired = re.sub(r",\s*([}\]])", r"\1", repaired)
        try:
            parsed = json.loads(repaired)
            if isinstance(parsed, dict) and parsed.get("ingredients") and parsed.get("steps"):
                return parsed
        except json.JSONDecodeError:
            continue
    return None


def _extract_json_object(raw: str) -> dict[str, Any]:
    text = raw.strip()
    # Strip markdown code fences if present
    fence_match = re.search(r"```(?:json)?\s*([\s\S]*?)\s*```", text)
    if fence_match:
        text = fence_match.group(1).strip()

    try:
        parsed = json.loads(text)
    except json.JSONDecodeError:
        # Try extracting first {...} block
        start = text.find("{")
        end = text.rfind("}")
        if start != -1 and end > start:
            try:
                parsed = json.loads(text[start : end + 1])
            except json.JSONDecodeError:
                parsed = _repair_truncated_json(text)
        else:
            parsed = _repair_truncated_json(text)
        if parsed is None:
            raise RecipeValidationError("Response did not contain a valid JSON object.")

    if not isinstance(parsed, dict):
        raise RecipeValidationError("Root JSON value must be an object.")
    return parsed


def _to_number(value: Any, field: str, default: float | None = None) -> float:
    if value is None and default is not None:
        return default
    if isinstance(value, bool):
        raise RecipeValidationError(f"Field '{field}' must be a number, got bool.")
    try:
        num = float(value)
    except (TypeError, ValueError) as exc:
        raise RecipeValidationError(f"Field '{field}' must be numeric, got {value!r}.") from exc
    if num < 0:
        raise RecipeValidationError(f"Field '{field}' must be non-negative.")
    return round(num, 3)


NUTRITION_KEYS = ("calories_kcal", "protein_g", "carbs_g", "fat_g")


def _normalize_nutrition(raw_nut: Any, context: str) -> dict[str, float]:
    if not isinstance(raw_nut, dict):
        return {k: 0.0 for k in NUTRITION_KEYS}
    return {k: round(_to_number(raw_nut.get(k, 0), f"{context}.{k}", default=0.0), 1) for k in NUTRITION_KEYS}


def compute_nutrition_summary(ingredients: list[dict[str, Any]], servings: int) -> dict[str, Any]:
    """Compute nutrition_total, nutrition_per_serving, and +/-30% low-confidence ranges."""
    safe_servings = max(1, int(servings or 1))
    total = {k: 0.0 for k in NUTRITION_KEYS}
    low_sum = {k: 0.0 for k in NUTRITION_KEYS}
    high_sum = {k: 0.0 for k in NUTRITION_KEYS}

    for ing in ingredients:
        nut = ing.get("nutrition") or {}
        is_low = ing.get("confidence") == "low"
        factor_min = 0.7 if is_low else 1.0
        factor_max = 1.3 if is_low else 1.0
        for k in NUTRITION_KEYS:
            val = float(nut.get(k, 0) or 0)
            total[k] += val
            low_sum[k] += val * factor_min
            high_sum[k] += val * factor_max

    total = {k: round(v, 1) for k, v in total.items()}
    per_serving = {k: round(v / safe_servings, 1) for k, v in total.items()}
    per_serving_range = {
        k: {
            "min": round(low_sum[k] / safe_servings, 1),
            "max": round(high_sum[k] / safe_servings, 1),
        }
        for k in NUTRITION_KEYS
    }
    return {
        "nutrition_total": total,
        "nutrition_per_serving": per_serving,
        "nutrition_per_serving_range": per_serving_range,
    }


def validate_and_normalize_recipe(
    raw: str | dict[str, Any], allow_missing_nutrition: bool = False
) -> dict[str, Any]:
    """Validate and normalize a recipe JSON string or dict against the Andaaz Se schema."""
    data = _extract_json_object(raw) if isinstance(raw, str) else copy.deepcopy(raw)
    if not isinstance(data, dict):
        raise RecipeValidationError("Recipe payload must be a JSON object.")

    title = str(data.get("title") or "").strip()
    if not title:
        raise RecipeValidationError("Missing non-empty 'title'.")

    servings = int(round(_to_number(data.get("servings", 4), "servings")))
    if servings < 1:
        servings = 1
    prep_time_min = int(round(_to_number(data.get("prep_time_min", 0), "prep_time_min")))
    cook_time_min = int(round(_to_number(data.get("cook_time_min", 0), "cook_time_min")))

    raw_ingredients = data.get("ingredients")
    if not isinstance(raw_ingredients, list) or len(raw_ingredients) == 0:
        raise RecipeValidationError("'ingredients' must be a non-empty list.")

    ingredients: list[dict[str, Any]] = []
    for idx, item in enumerate(raw_ingredients):
        if not isinstance(item, dict):
            raise RecipeValidationError(f"Ingredient at index {idx} must be an object.")
        name = str(item.get("name") or "").strip()
        if not name:
            raise RecipeValidationError(f"Ingredient {idx} missing 'name'.")
        original_phrase = str(item.get("original_phrase") or name).strip()
        quantity = _to_number(item.get("quantity", 1), f"ingredients[{idx}].quantity")
        unit = str(item.get("unit") or "unit").strip()
        grams_estimate = _to_number(item.get("grams_estimate", 0), f"ingredients[{idx}].grams_estimate", default=0.0)
        confidence = str(item.get("confidence") or "low").strip().lower()
        if confidence not in VALID_CONFIDENCE:
            confidence = "low"
        note = str(item.get("note") or "").strip()
        nutrition = _normalize_nutrition(item.get("nutrition"), f"ingredients[{idx}].nutrition")
        ingredients.append(
            {
                "name": name,
                "original_phrase": original_phrase,
                "quantity": quantity,
                "unit": unit,
                "grams_estimate": grams_estimate,
                "confidence": confidence,
                "note": note,
                "nutrition": nutrition,
            }
        )

    raw_steps = data.get("steps")
    if not isinstance(raw_steps, list) or len(raw_steps) == 0:
        raise RecipeValidationError("'steps' must be a non-empty list.")

    steps: list[dict[str, Any]] = []
    for idx, step in enumerate(raw_steps):
        if not isinstance(step, dict):
            raise RecipeValidationError(f"Step at index {idx} must be an object.")
        instruction = str(step.get("instruction") or "").strip()
        if not instruction:
            raise RecipeValidationError(f"Step {idx} missing 'instruction'.")
        step_obj: dict[str, Any] = {
            "n": int(step.get("n") or (idx + 1)),
            "instruction": instruction,
            "duration_min": _to_number(step.get("duration_min", 0), f"steps[{idx}].duration_min", default=0.0),
            "visual_cue": str(step.get("visual_cue") or "").strip(),
        }
        if step.get("frame_index") is not None:
            try:
                fi = int(step["frame_index"])
                if fi >= 0:
                    step_obj["frame_index"] = fi
            except (TypeError, ValueError):
                pass
        steps.append(step_obj)

    raw_tips = data.get("tips") or []
    if not isinstance(raw_tips, list):
        raw_tips = [str(raw_tips)]
    tips = [str(t).strip() for t in raw_tips if str(t).strip()]

    summary = compute_nutrition_summary(ingredients, servings)
    raw_total = data.get("nutrition_total")
    if isinstance(raw_total, dict):
        parsed_total = _normalize_nutrition(raw_total, "nutrition_total")
        expected_cal = summary["nutrition_total"]["calories_kcal"]
        reported_cal = parsed_total["calories_kcal"]
        if expected_cal > 0 and abs(reported_cal - expected_cal) > max(25.0, 0.15 * expected_cal):
            raise RecipeValidationError(
                f"nutrition_total.calories_kcal ({reported_cal}) does not match sum of ingredients ({expected_cal})."
            )

    result = {
        "title": title,
        "servings": servings,
        "prep_time_min": prep_time_min,
        "cook_time_min": cook_time_min,
        "ingredients": ingredients,
        "nutrition_total": summary["nutrition_total"],
        "nutrition_per_serving": summary["nutrition_per_serving"],
        "nutrition_per_serving_range": summary["nutrition_per_serving_range"],
        "nutrition_unavailable": bool(data.get("nutrition_unavailable") or allow_missing_nutrition),
        "steps": steps,
        "tips": tips,
    }
    for opt_key in ("cook_name", "occasion"):
        if data.get(opt_key):
            result[opt_key] = str(data[opt_key]).strip()
    return result


def _nice_round(val: float) -> float:
    if val == 0:
        return 0.0
    if val < 1:
        return round(val, 2)
    if val < 10:
        return round(val, 1)
    return round(val)


def scale_recipe(recipe: dict[str, Any], target_servings: int) -> dict[str, Any]:
    """Scale ingredient quantities to target_servings.

    Low-confidence items are NOT auto-scaled; instead they receive a clear scaling_note
    so cooks adjust them to taste.
    """
    if target_servings < 1:
        raise ValueError("target_servings must be >= 1")

    scaled = copy.deepcopy(recipe)
    base_servings = max(1, int(scaled.get("servings", 1)))
    factor = target_servings / base_servings
    scaled["servings"] = target_servings

    for ing in scaled.get("ingredients", []):
        if ing.get("confidence") == "low":
            ing["scaling_skipped"] = True
            ing["scaling_note"] = "Low-confidence estimate; adjust to taste when scaling."
        else:
            ing["scaling_skipped"] = False
            ing["quantity"] = _nice_round(float(ing.get("quantity", 0)) * factor)
            if ing.get("grams_estimate"):
                ing["grams_estimate"] = _nice_round(float(ing["grams_estimate"]) * factor)

    return scaled


def pick_clarify_candidates(recipe: dict[str, Any], max_items: int = 2) -> list[dict[str, Any]]:
    """Return up to max_items low-confidence ingredients for user clarification."""
    lows = [ing for ing in recipe.get("ingredients", []) if ing.get("confidence") == "low"]
    return lows[:max_items]
