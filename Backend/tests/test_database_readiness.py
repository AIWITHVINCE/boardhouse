from unittest.mock import Mock

from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError

from app.db.session import get_db
from app.main import app


def test_readiness_returns_ready_when_database_query_succeeds():
    session = Mock()

    def override_get_db():
        yield session

    app.dependency_overrides[get_db] = override_get_db
    try:
        response = TestClient(app).get("/ready")
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 200
    assert response.json() == {"status": "ready", "service": "boardly-api"}
    session.execute.assert_called_once()


def test_readiness_hides_database_error_details():
    session = Mock()
    session.execute.side_effect = OperationalError(
        "SELECT 1", {}, Exception("private connection detail")
    )

    def override_get_db():
        yield session

    app.dependency_overrides[get_db] = override_get_db
    try:
        response = TestClient(app).get("/ready")
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 503
    assert response.json() == {"detail": "Database is unavailable."}
    assert "private connection detail" not in response.text
