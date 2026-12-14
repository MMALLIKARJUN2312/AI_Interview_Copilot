import secrets

import pytest
from pydantic import ValidationError

from app.core.config import Settings, load_settings


@pytest.fixture
def production_config() -> dict:
    return {
        "ENVIRONMENT": "production",
        "DATABASE_URL": (
            "postgresql://test:test@db:5432/interview_test"
        ),
        "JWT_SECRET": secrets.token_hex(32),
        "JWT_ALGORITHM": "HS256",
        "ACCESS_TOKEN_EXPIRE_MINUTES": 30,
        "REFRESH_TOKEN_EXPIRE_DAYS": 30,
        "REFRESH_COOKIE_SECURE": True,
        "REFRESH_COOKIE_SAMESITE": "lax",
        "REFRESH_COOKIE_DOMAIN": None,
        "CORS_ORIGINS": "https://app.example.com",
        "RATE_LIMIT_ENABLED": True,
        "RATE_LIMIT_STORAGE_URI": "redis://redis:6379/0",
        "RATE_LIMIT_KEY_PREFIX": "interview-production-test",
        "STORAGE_BACKEND": "s3",
        "S3_BUCKET_NAME": "interview-test-bucket",
        "AWS_REGION": "ap-south-2",
        "AI_PROVIDER_CHAIN": "gemini",
        "GEMINI_API_KEY": "fake-gemini-credential",
        "GEMINI_MODEL": "fake-gemini-model",
        "GROQ_API_KEY": None,
        "OPENROUTER_API_KEY": None,
        "CODE_EXECUTION_API_URL": (
            "https://runner.example.com/api/v2"
        ),
        "CODE_EXECUTION_AUTH_TOKEN": "fake-runner-token",
        "CODE_EXECUTION_TIMEOUT_SECONDS": 15,
    }


def build_settings(
    config: dict,
    **overrides,
) -> Settings:
    return Settings(
        _env_file=None,
        **{
            **config,
            **overrides,
        },
    )


def test_valid_production_configuration(
    production_config,
):
    settings = build_settings(production_config)

    assert settings.ENVIRONMENT == "production"
    assert settings.RATE_LIMIT_ENABLED is True
    assert settings.REFRESH_COOKIE_SECURE is True
    assert settings.STORAGE_BACKEND == "s3"


def test_valid_development_configuration(
    production_config,
):
    settings = build_settings(
        production_config,
        ENVIRONMENT="development",
        JWT_SECRET="development-secret",
        REFRESH_COOKIE_SECURE=False,
        CORS_ORIGINS="http://localhost:3000",
        RATE_LIMIT_STORAGE_URI="memory://",
        RATE_LIMIT_ENABLED=False,
        STORAGE_BACKEND="local",
        S3_BUCKET_NAME=None,
        AWS_REGION=None,
        GEMINI_API_KEY=None,
        CODE_EXECUTION_API_URL=(
            "http://localhost:2000/api/v2"
        ),
        CODE_EXECUTION_AUTH_TOKEN=None,
    )

    assert settings.ENVIRONMENT == "development"
    assert settings.RATE_LIMIT_STORAGE_URI == "memory://"


@pytest.mark.parametrize(
    "secret",
    [
        "",
        "secret",
        "test-secret",
        "change-me",
        "short-secret",
        "change-me-to-a-long-random-secret",
    ],
)
def test_rejects_weak_production_jwt_secret(
    production_config,
    secret,
):
    with pytest.raises(
        ValidationError,
        match="JWT_SECRET",
    ):
        build_settings(
            production_config,
            JWT_SECRET=secret,
        )


def test_rejects_unsupported_jwt_algorithm(
    production_config,
):
    with pytest.raises(
        ValidationError,
        match="JWT_ALGORITHM",
    ):
        build_settings(
            production_config,
            JWT_ALGORITHM="none",
        )


def test_rejects_insecure_production_cookie(
    production_config,
):
    with pytest.raises(
        ValidationError,
        match="REFRESH_COOKIE_SECURE",
    ):
        build_settings(
            production_config,
            REFRESH_COOKIE_SECURE=False,
        )


@pytest.mark.parametrize(
    "origin",
    [
        "",
        "*",
        "http://app.example.com",
        "https://app.example.com/",
        "https://app.example.com/path",
        "https://app.example.com?query=value",
        "https://app.example.com#fragment",
        "https://user:password@app.example.com",
        "https://*.example.com",
        "https://app.example.com:invalid",
    ],
)
def test_rejects_invalid_production_cors(
    production_config,
    origin,
):
    with pytest.raises(ValidationError):
        build_settings(
            production_config,
            CORS_ORIGINS=origin,
        )


def test_accepts_multiple_https_origins(
    production_config,
):
    settings = build_settings(
        production_config,
        CORS_ORIGINS=(
            "https://app.example.com,"
            "https://admin.example.com"
        ),
    )

    assert settings.cors_origins_list == [
        "https://app.example.com",
        "https://admin.example.com",
    ]


def test_rejects_disabled_production_rate_limiting(
    production_config,
):
    with pytest.raises(
        ValidationError,
        match="RATE_LIMIT_ENABLED",
    ):
        build_settings(
            production_config,
            RATE_LIMIT_ENABLED=False,
        )


@pytest.mark.parametrize(
    "uri",
    [
        "memory://",
        "redis://",
        "rediss://",
        "redis://redis:invalid",
        "redis+unix://",
    ],
)
def test_rejects_invalid_production_rate_limit_storage(
    production_config,
    uri,
):
    with pytest.raises(ValidationError):
        build_settings(
            production_config,
            RATE_LIMIT_STORAGE_URI=uri,
        )


def test_accepts_tls_redis(
    production_config,
):
    settings = build_settings(
        production_config,
        RATE_LIMIT_STORAGE_URI=(
            "rediss://redis.example.com:6379/0"
        ),
    )

    assert settings.RATE_LIMIT_STORAGE_URI.startswith(
        "rediss://"
    )


@pytest.mark.parametrize(
    "overrides",
    [
        {"S3_BUCKET_NAME": None},
        {"S3_BUCKET_NAME": ""},
        {"AWS_REGION": None},
        {"AWS_REGION": ""},
    ],
)
def test_rejects_incomplete_s3_configuration(
    production_config,
    overrides,
):
    with pytest.raises(ValidationError):
        build_settings(
            production_config,
            **overrides,
        )


@pytest.mark.parametrize(
    "provider_chain",
    [
        "",
        "unknown-provider",
        "gemini,gemini",
        "gemini,unknown-provider",
    ],
)
def test_rejects_invalid_ai_provider_chain(
    production_config,
    provider_chain,
):
    with pytest.raises(
        ValidationError,
        match="AI_PROVIDER_CHAIN",
    ):
        build_settings(
            production_config,
            AI_PROVIDER_CHAIN=provider_chain,
        )


@pytest.mark.parametrize(
    "api_key",
    [
        None,
        "",
        " ",
        "test-key",
        "your-gemini-api-key",
    ],
)
def test_rejects_missing_or_placeholder_ai_key(
    production_config,
    api_key,
):
    with pytest.raises(
        ValidationError,
        match="API key",
    ):
        build_settings(
            production_config,
            GEMINI_API_KEY=api_key,
        )


def test_rejects_incomplete_fallback_configuration(
    production_config,
):
    with pytest.raises(
        ValidationError,
        match="API key",
    ):
        build_settings(
            production_config,
            AI_PROVIDER_CHAIN="gemini,groq",
            GROQ_API_KEY=None,
        )


def test_accepts_configured_fallback_providers(
    production_config,
):
    settings = build_settings(
        production_config,
        AI_PROVIDER_CHAIN="gemini,groq",
        GROQ_API_KEY="fake-groq-credential",
        GROQ_MODEL="fake-groq-model",
    )

    assert settings.AI_PROVIDER_CHAIN == "gemini,groq"


@pytest.mark.parametrize(
    "endpoint",
    [
        "",
        "http://runner.example.com/api/v2",
        "ftp://runner.example.com/api/v2",
        "https://",
        "https://runner.example.com:invalid/api/v2",
        "https://user:password@runner.example.com/api/v2",
        "https://runner.example.com/api/v2?token=secret",
        "https://runner.example.com/api/v2#fragment",
        "https://runner.example.com/invalid path",
        "https://runner.example.com:65536/api/v2",
    ],
)
def test_rejects_invalid_production_code_runner(
    production_config,
    endpoint,
):
    with pytest.raises(
        ValidationError,
        match="CODE_EXECUTION_API_URL",
    ):
        build_settings(
            production_config,
            CODE_EXECUTION_API_URL=endpoint,
        )
        
def test_accepts_valid_production_code_runner(
    production_config,
):
    endpoint = "https://runner.example.com:8443/api/v2"

    settings = build_settings(
        production_config,
        CODE_EXECUTION_API_URL=endpoint,
        CODE_EXECUTION_AUTH_TOKEN="fake-runner-token",
    )

    assert settings.CODE_EXECUTION_API_URL == endpoint

    assert (
        settings.CODE_EXECUTION_AUTH_TOKEN.get_secret_value()
        == "fake-runner-token"
    )

@pytest.mark.parametrize(
    "token",
    [
        None,
        "",
        " ",
    ],
)
def test_requires_production_code_runner_token(
    production_config,
    token,
):
    with pytest.raises(
        ValidationError,
        match="CODE_EXECUTION_AUTH_TOKEN",
    ):
        build_settings(
            production_config,
            CODE_EXECUTION_AUTH_TOKEN=token,
        )


@pytest.mark.parametrize(
    "overrides",
    [
        {"ACCESS_TOKEN_EXPIRE_MINUTES": 0},
        {"ACCESS_TOKEN_EXPIRE_MINUTES": -1},
        {"REFRESH_TOKEN_EXPIRE_DAYS": 0},
        {"CODE_EXECUTION_TIMEOUT_SECONDS": 0},
        {"CODE_EXECUTION_TIMEOUT_SECONDS": 121},
    ],
)
def test_rejects_invalid_numeric_settings(
    production_config,
    overrides,
):
    with pytest.raises(ValidationError):
        build_settings(
            production_config,
            **overrides,
        )


def test_settings_repr_hides_sensitive_values(
    production_config,
):
    settings = build_settings(production_config)

    representation = repr(settings)

    assert production_config["JWT_SECRET"] not in representation
    assert production_config["DATABASE_URL"] not in representation
    assert production_config["GEMINI_API_KEY"] not in representation
    assert (
        production_config["RATE_LIMIT_STORAGE_URI"]
        not in representation
    )


def test_validation_error_hides_sensitive_input(
    production_config,
):
    sensitive_value = secrets.token_hex(32)

    with pytest.raises(ValidationError) as exc_info:
        build_settings(
            production_config,
            JWT_SECRET=sensitive_value,
            REFRESH_COOKIE_SECURE=False,
        )

    assert sensitive_value not in str(exc_info.value)


def test_startup_failure_is_sanitized(
    monkeypatch,
    production_config,
):
    sensitive_value = secrets.token_hex(32)

    original_settings_class = Settings

    def invalid_settings():
        return original_settings_class(
            _env_file=None,
            **{
                **production_config,
                "JWT_SECRET": sensitive_value,
                "REFRESH_COOKIE_SECURE": False,
            },
        )

    monkeypatch.setattr(
        "app.core.config.Settings",
        invalid_settings,
    )

    with pytest.raises(RuntimeError) as exc_info:
        load_settings()

    assert sensitive_value not in str(exc_info.value)

    assert (
        "Application configuration validation failed"
        in str(exc_info.value)
    )