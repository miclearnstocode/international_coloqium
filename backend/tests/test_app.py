from app import app
from utils.errors import internal_error_response


def test_health_endpoint_returns_running_message():
    response = app.test_client().get("/")

    assert response.status_code == 200
    assert response.get_json() == {
        "message": "International Colloquium Backend is running!"
    }


def test_unexpected_error_response_does_not_expose_exception_details():
    secret_detail = "database password must not be returned"

    try:
        raise RuntimeError(secret_detail)
    except RuntimeError:
        with app.test_request_context("/api/test", method="GET"):
            response, status = internal_error_response("Request failed")

    assert status == 500
    assert response.get_json() == {"detail": "Request failed"}
    assert secret_detail not in response.get_data(as_text=True)


def test_register_rejects_malformed_json():
    response = app.test_client().post(
        "/api/register",
        data="{not-json",
        content_type="application/json",
    )
    assert response.status_code == 400
    assert response.get_json() == {"detail": "Send registration details as JSON"}


def test_add_suc_rejects_malformed_json():
    response = app.test_client().post(
        "/api/sucs/add",
        data="{not-json",
        content_type="application/json",
    )
    assert response.status_code == 400
    assert response.get_json() == {"detail": "Send university/agency details as JSON"}
