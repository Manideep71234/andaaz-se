import json
import sys
from pathlib import Path

import pytest

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from shared.models import (
    RecipeValidationError,
    pick_clarify_candidates,
    scale_recipe,
    validate_and_normalize_recipe,
)


def _sample_recipe():
    return {
        "title": "Test Gajar Halwa",
        "servings": 4,
        "prep_time_min": 10,
        "cook_time_min": 30,
        "ingredients": [
            {
                "name": "Carrots",
                "original_phrase": "ek kilo gajar",
                "quantity": 1,
                "unit": "kg",
                "grams_estimate": 1000,
                "confidence": "high",
                "note": "grated",
            },
            {
                "name": "Sugar",
                "original_phrase": "itna sa chini",
                "quantity": 0.5,
                "unit": "cup",
                "grams_estimate": 100,
                "confidence": "low",
                "note": "to taste",
            },
        ],
        "steps": [
            {
                "n": 1,
                "instruction": "Cook carrots in ghee.",
                "duration_min": 15,
                "visual_cue": "Carrots turn glossy",
            }
        ],
        "tips": ["Use red carrots."],
    }


def test_validate_handles_markdown_fences():
    raw = f"Here is the JSON:\n```json\n{json.dumps(_sample_recipe())}\n```"
    validated = validate_and_normalize_recipe(raw)
    assert validated["title"] == "Test Gajar Halwa"
    assert validated["ingredients"][1]["confidence"] == "low"
    assert validated["ingredients"][1]["original_phrase"] == "itna sa chini"


def test_validate_rejects_empty_ingredients():
    bad = _sample_recipe()
    bad["ingredients"] = []
    with pytest.raises(RecipeValidationError):
        validate_and_normalize_recipe(bad)


def test_validate_rejects_malformed_json():
    with pytest.raises(RecipeValidationError):
        validate_and_normalize_recipe("not json at all")


def test_scale_recipe_skips_low_confidence():
    scaled = scale_recipe(_sample_recipe(), target_servings=8)
    assert scaled["servings"] == 8
    # High confidence doubled
    assert scaled["ingredients"][0]["quantity"] == 2
    assert scaled["ingredients"][0]["grams_estimate"] == 2000
    assert scaled["ingredients"][0]["scaling_skipped"] is False
    # Low confidence preserved with note
    assert scaled["ingredients"][1]["quantity"] == 0.5
    assert scaled["ingredients"][1]["scaling_skipped"] is True
    assert "Low-confidence" in scaled["ingredients"][1]["scaling_note"]


def test_pick_clarify_candidates_limits_to_two():
    rec = _sample_recipe()
    rec["ingredients"].append(
        {
            "name": "Cardamom",
            "original_phrase": "ek chutki",
            "quantity": 0.25,
            "unit": "tsp",
            "grams_estimate": 1,
            "confidence": "low",
            "note": "",
        }
    )
    rec["ingredients"].append(
        {
            "name": "Nuts",
            "original_phrase": "thode se",
            "quantity": 2,
            "unit": "tbsp",
            "grams_estimate": 20,
            "confidence": "low",
            "note": "",
        }
    )
    candidates = pick_clarify_candidates(rec, max_items=2)
    assert len(candidates) == 2
    assert all(c["confidence"] == "low" for c in candidates)


def test_nutrition_totals_and_low_confidence_range():
    rec = _sample_recipe()
    rec["ingredients"][0]["nutrition"] = {"calories_kcal": 400, "protein_g": 8, "carbs_g": 90, "fat_g": 2}
    rec["ingredients"][1]["nutrition"] = {"calories_kcal": 400, "protein_g": 0, "carbs_g": 100, "fat_g": 0}
    rec["nutrition_total"] = {"calories_kcal": 800, "protein_g": 8, "carbs_g": 190, "fat_g": 2}

    validated = validate_and_normalize_recipe(rec)
    assert validated["nutrition_total"]["calories_kcal"] == 800.0
    assert validated["nutrition_per_serving"]["calories_kcal"] == 200.0
    # Ingredient 0 (high): 400; Ingredient 1 (low): 400 * 0.7 = 280 .. 400 * 1.3 = 520
    # Sum min = 680 / 4 = 170; Sum max = 920 / 4 = 230
    cal_range = validated["nutrition_per_serving_range"]["calories_kcal"]
    assert cal_range["min"] == 170.0
    assert cal_range["max"] == 230.0


def test_nutrition_mismatch_or_negative_rejected():
    rec = _sample_recipe()
    rec["ingredients"][0]["nutrition"] = {"calories_kcal": 400, "protein_g": 8, "carbs_g": 90, "fat_g": 2}
    rec["nutrition_total"] = {"calories_kcal": 1200, "protein_g": 8, "carbs_g": 90, "fat_g": 2}
    with pytest.raises(RecipeValidationError):
        validate_and_normalize_recipe(rec)

    rec["nutrition_total"]["calories_kcal"] = 400
    rec["ingredients"][0]["nutrition"]["fat_g"] = -5
    with pytest.raises(RecipeValidationError):
        validate_and_normalize_recipe(rec)


def test_truncated_json_repair_fixture():
    rec = _sample_recipe()
    full_str = json.dumps(rec)
    # Truncate right after steps array closes, dropping tips & outer '}'
    cut_idx = full_str.rfind(', "tips":')
    truncated = full_str[:cut_idx] + ","
    repaired = validate_and_normalize_recipe(truncated)
    assert repaired["title"] == "Test Gajar Halwa"
    assert len(repaired["ingredients"]) == 2
    assert len(repaired["steps"]) == 1
