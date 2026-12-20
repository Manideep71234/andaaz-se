import json
import sys
from pathlib import Path
from unittest.mock import patch

import pytest
from botocore.exceptions import ClientError

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from shared import aws_clients


VALID_RECIPE = {
    "title": "Dadi's Gajar Halwa",
    "servings": 4,
    "prep_time_min": 15,
    "cook_time_min": 40,
    "ingredients": [
        {
            "name": "Red carrots",
            "original_phrase": "ek kilo gajar",
            "quantity": 1,
            "unit": "kg",
            "grams_estimate": 1000,
            "confidence": "high",
            "note": "",
        }
    ],
    "steps": [
        {
            "n": 1,
            "instruction": "Cook carrots in ghee.",
            "duration_min": 15,
            "visual_cue": "Carrots turn glossy",
        }
    ],
    "tips": ["Use red winter carrots."],
}


def test_bedrock_validation_exception_falls_back_to_gemini(monkeypatch):
    monkeypatch.setattr(aws_clients, "MOCK_AWS", False)
    monkeypatch.setenv("LLM_PROVIDER", "bedrock")
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")

    blocked_err = ClientError(
        {"Error": {"Code": "ValidationException", "Message": "Operation not allowed"}},
        "Converse",
    )

    with patch.object(aws_clients, "_structure_via_bedrock", side_effect=blocked_err), patch.object(
        aws_clients, "_gemini_converse_with_backoff", return_value=json.dumps(VALID_RECIPE)
    ) as gem_mock:
        recipe, provider = aws_clients.invoke_llm_structure("ek kilo gajar", [])

    assert provider == "gemini-fallback"
    assert recipe["title"] == "Dadi's Gajar Halwa"
    gem_mock.assert_called_once()


def test_gemini_provider_retries_once_on_invalid_json(monkeypatch):
    monkeypatch.setattr(aws_clients, "MOCK_AWS", False)
    monkeypatch.setenv("LLM_PROVIDER", "gemini")
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")

    with patch.object(
        aws_clients,
        "_gemini_converse_with_backoff",
        side_effect=["{bad json", json.dumps(VALID_RECIPE)],
    ) as gem_mock:
        recipe, provider = aws_clients.invoke_llm_structure("ek kilo gajar", [])

    assert provider == "gemini"
    assert recipe["title"] == "Dadi's Gajar Halwa"
    assert gem_mock.call_count == 2


def test_bedrock_error_raises_if_no_gemini_key(monkeypatch):
    monkeypatch.setattr(aws_clients, "MOCK_AWS", False)
    monkeypatch.setenv("LLM_PROVIDER", "bedrock")
    monkeypatch.setenv("GEMINI_API_KEY", "")
    monkeypatch.setattr(aws_clients, "GEMINI_API_KEY", "")

    blocked_err = ClientError(
        {"Error": {"Code": "AccessDeniedException", "Message": "Denied"}},
        "Converse",
    )

    with patch.object(aws_clients, "_structure_via_bedrock", side_effect=blocked_err):
        with pytest.raises(ClientError):
            aws_clients.invoke_llm_structure("ek kilo gajar", [])


def test_long_12_ingredient_aloo_paratha_retries_without_nutrition_on_truncation(monkeypatch):
    monkeypatch.setattr(aws_clients, "MOCK_AWS", False)
    monkeypatch.setenv("LLM_PROVIDER", "gemini")
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")

    aloo_transcript = (
        "Do cup gehu ka atta, thoda namak, ek chammach ghee, paani andaaz se. "
        "Filling ke liye chaar uble aloo, barik kata pyaz, do hari mirch, adrak, "
        "dhaniya patti, ek chammach jeera, aadha chammach amchur, garam masala, aur upar se makkhan."
    )
    ingredients_12 = [
        {
            "name": name,
            "original_phrase": phrase,
            "quantity": 1,
            "unit": "tbsp",
            "grams_estimate": 20,
            "confidence": "medium",
            "note": "Aloo paratha item",
        }
        for name, phrase in [
            ("Whole wheat flour", "do cup gehu ka atta"),
            ("Salt", "thoda namak"),
            ("Ghee", "ek chammach ghee"),
            ("Water", "paani andaaz se"),
            ("Boiled potatoes", "chaar uble aloo"),
            ("Onion", "barik kata pyaz"),
            ("Green chilli", "do hari mirch"),
            ("Ginger", "adrak"),
            ("Coriander leaves", "dhaniya patti"),
            ("Cumin", "ek chammach jeera"),
            ("Amchur", "aadha chammach amchur"),
            ("Butter", "upar se makkhan"),
        ]
    ]
    compact_recipe = {
        "title": "Aloo Paratha",
        "servings": 4,
        "prep_time_min": 20,
        "cook_time_min": 20,
        "ingredients": ingredients_12,
        "steps": [
            {"n": 1, "instruction": "Knead soft dough.", "duration_min": 10, "visual_cue": "Smooth dough"},
            {"n": 2, "instruction": "Mash potatoes with spices.", "duration_min": 5, "visual_cue": "Even filling"},
            {"n": 3, "instruction": "Stuff, roll, and roast with ghee.", "duration_min": 15, "visual_cue": "Golden brown spots"},
        ],
        "tips": ["Serve hot with butter and curd."],
    }

    with patch.object(
        aws_clients,
        "_gemini_converse_with_backoff",
        side_effect=[
            aws_clients.RecipeValidationError("Gemini output truncated at MAX_TOKENS."),
            '{"title": "Aloo Paratha", "broken": ',
            json.dumps(compact_recipe),
        ],
    ) as gem_mock:
        recipe, provider = aws_clients.invoke_llm_structure(aloo_transcript, [])

    assert provider == "gemini"
    assert recipe["title"] == "Aloo Paratha"
    assert len(recipe["ingredients"]) == 12
    assert recipe["nutrition_unavailable"] is True
    assert gem_mock.call_count == 3
