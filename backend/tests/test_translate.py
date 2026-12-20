import sys
from pathlib import Path
from unittest.mock import MagicMock, patch

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from shared import aws_clients


def test_en_to_hi_keeps_original_phrase_untouched(monkeypatch):
    monkeypatch.setattr(aws_clients, "MOCK_AWS", False)

    fake_client = MagicMock()
    fake_client.translate_text.side_effect = lambda Text, SourceLanguageCode, TargetLanguageCode: {
        "TranslatedText": f"HI({Text})"
    }

    recipe = {
        "title": "Gajar Halwa",
        "servings": 4,
        "prep_time_min": 15,
        "cook_time_min": 30,
        "ingredients": [
            {
                "name": "Red Carrots",
                "original_phrase": "ek kilo laal gajar",
                "quantity": 1,
                "unit": "kg",
                "grams_estimate": 1000,
                "confidence": "high",
                "note": "Grated",
            }
        ],
        "steps": [
            {
                "n": 1,
                "instruction": "Cook carrots in ghee.",
                "duration_min": 10,
                "visual_cue": "Carrots turn glossy.",
            }
        ],
        "tips": ["Use red winter carrots."],
    }

    with patch.object(aws_clients.boto3, "client", return_value=fake_client):
        hi = aws_clients.translate_recipe_fields(recipe, target_lang="hi")

    assert hi["title"] == "HI(Gajar Halwa)"
    assert hi["ingredients"][0]["name"] == "HI(Red Carrots)"
    assert hi["ingredients"][0]["original_phrase"] == "ek kilo laal gajar"
    assert hi["steps"][0]["instruction"] == "HI(Cook carrots in ghee.)"
    assert hi["tips"][0] == "HI(Use red winter carrots.)"


def test_hi_to_en_only_translates_devanagari(monkeypatch):
    monkeypatch.setattr(aws_clients, "MOCK_AWS", False)

    fake_client = MagicMock()
    fake_client.translate_text.return_value = {"TranslatedText": "Red carrots"}

    # Romanized Hinglish -> NOT Devanagari -> should NOT call Amazon Translate
    assert aws_clients.translate_text("ek kilo laal gajar", "hi", "en", fake_client) == "ek kilo laal gajar"
    fake_client.translate_text.assert_not_called()

    # Devanagari -> SHOULD call Amazon Translate
    assert aws_clients.translate_text("लाल गाजर", "hi", "en", fake_client) == "Red carrots"
    fake_client.translate_text.assert_called_once()
