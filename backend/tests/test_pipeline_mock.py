import json
import os
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ["MOCK_AWS"] = "true"

from functions.clarify.app import lambda_handler as clarify_handler
from functions.get_recipe.app import lambda_handler as get_recipe_handler
from functions.get_status.app import lambda_handler as get_status_handler
from functions.get_upload_url.app import lambda_handler as get_upload_url_handler
from functions.list_recipes.app import lambda_handler as list_recipes_handler
from functions.start_pipeline.app import lambda_handler as start_pipeline_handler
from functions.update_recipe.app import lambda_handler as update_recipe_handler


def test_unsupported_file_rejected():
    resp = get_upload_url_handler(
        {
            "headers": {"x-session-id": "test-sess"},
            "body": json.dumps({"filename": "recipe.pdf", "size_bytes": 1000}),
        }
    )
    assert resp["statusCode"] == 415


def test_full_mock_pipeline_end_to_end():
    # 1. Get upload URL
    up_resp = get_upload_url_handler(
        {
            "headers": {"x-session-id": "test-sess"},
            "body": json.dumps({"filename": "dadi_halwa.mp4", "size_bytes": 1024 * 1024}),
        }
    )
    assert up_resp["statusCode"] == 200
    up_data = json.loads(up_resp["body"])
    job_id = up_data["job_id"]

    # 2. Start pipeline synchronously in mock mode
    start_resp = start_pipeline_handler(
        {
            "pathParameters": {"job_id": job_id},
            "body": json.dumps({"sync_mock": True}),
        }
    )
    assert start_resp["statusCode"] == 200

    # 3. Poll status
    st_resp = get_status_handler({"pathParameters": {"job_id": job_id}})
    assert st_resp["statusCode"] == 200
    st_data = json.loads(st_resp["body"])
    assert st_data["status"] == "DONE"
    recipe_id = st_data["recipe_id"]

    # 4. Get recipe
    rec_resp = get_recipe_handler({"pathParameters": {"recipe_id": recipe_id}})
    assert rec_resp["statusCode"] == 200
    rec_data = json.loads(rec_resp["body"])
    assert len(rec_data["recipe"]["ingredients"]) >= 5
    assert len(rec_data["clarify_candidates"]) <= 2

    # 5. Inline update (including Family Cookbook cook_name & occasion)
    rec_data["recipe"]["servings"] = 6
    upd_resp = update_recipe_handler(
        {
            "pathParameters": {"recipe_id": recipe_id},
            "body": json.dumps({"recipe": rec_data["recipe"], "cook_name": "Nani", "occasion": "Diwali"}),
        }
    )
    assert upd_resp["statusCode"] == 200
    upd_body = json.loads(upd_resp["body"])
    assert upd_body["recipe"]["servings"] == 6
    assert upd_body["cook_name"] == "Nani"
    assert upd_body["occasion"] == "Diwali"

    # 6. Clarify low-confidence item
    cand = rec_data["clarify_candidates"][0]
    clar_resp = clarify_handler(
        {
            "pathParameters": {"recipe_id": recipe_id},
            "body": json.dumps(
                {"answers": [{"ingredient_name": cand["name"], "answer": "100 g"}]}
            ),
        }
    )
    assert clar_resp["statusCode"] == 200
    clar_data = json.loads(clar_resp["body"])
    updated_ing = next(i for i in clar_data["recipe"]["ingredients"] if i["name"] == cand["name"])
    assert updated_ing["confidence"] == "high"
    assert updated_ing["quantity"] == 100.0

    # 7. List recipes
    list_resp = list_recipes_handler({"headers": {"x-session-id": "test-sess"}})
    assert list_resp["statusCode"] == 200
    recipes = json.loads(list_resp["body"])["recipes"]
    assert any(r["recipe_id"] == recipe_id for r in recipes)
