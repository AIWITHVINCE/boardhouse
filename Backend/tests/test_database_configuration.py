import pytest

from app.db.session import get_database_url


def test_database_url_uses_individual_variables_and_escapes_password(monkeypatch):
    monkeypatch.setenv("BOARDLY_ENV", "production")
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setenv("BOARDLY_DB_HOST", "localhost")
    monkeypatch.setenv("BOARDLY_DB_PORT", "5432")
    monkeypatch.setenv("BOARDLY_DB_NAME", "boardly_test")
    monkeypatch.setenv("BOARDLY_DB_USER", "boardly")
    monkeypatch.setenv("BOARDLY_DB_PASSWORD", "p@ss:/word")

    url = get_database_url()

    assert url.drivername == "postgresql+psycopg"
    assert url.password == "p@ss:/word"
    assert url.database == "boardly_test"
    assert "p@ss:/word" not in url.render_as_string(hide_password=True)


def test_database_url_prefers_process_url_to_dotenv_variables(monkeypatch):
    monkeypatch.setenv("BOARDLY_ENV", "development")
    monkeypatch.setenv(
        "DATABASE_URL", "postgresql://test_user:test_password@localhost/boardly_test"
    )
    monkeypatch.setenv("BOARDLY_DB_HOST", "dotenv-host")

    url = get_database_url()

    assert url.drivername == "postgresql+psycopg"
    assert url.host == "localhost"
    assert url.username == "test_user"


def test_database_url_rejects_partial_variable_configuration(monkeypatch):
    monkeypatch.setenv("BOARDLY_ENV", "production")
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setenv("BOARDLY_DB_HOST", "localhost")
    monkeypatch.delenv("BOARDLY_DB_PORT", raising=False)
    monkeypatch.delenv("BOARDLY_DB_NAME", raising=False)
    monkeypatch.delenv("BOARDLY_DB_USER", raising=False)
    monkeypatch.delenv("BOARDLY_DB_PASSWORD", raising=False)

    with pytest.raises(RuntimeError, match="Database configuration is incomplete"):
        get_database_url()


def test_database_url_rejects_invalid_port(monkeypatch):
    monkeypatch.setenv("BOARDLY_ENV", "production")
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setenv("BOARDLY_DB_HOST", "localhost")
    monkeypatch.setenv("BOARDLY_DB_PORT", "70000")
    monkeypatch.setenv("BOARDLY_DB_NAME", "boardly_test")
    monkeypatch.setenv("BOARDLY_DB_USER", "boardly")
    monkeypatch.setenv("BOARDLY_DB_PASSWORD", "password")

    with pytest.raises(RuntimeError, match="BOARDLY_DB_PORT must be between"):
        get_database_url()
