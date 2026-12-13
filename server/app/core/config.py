from typing import Literal
from urllib.parse import urlsplit

from pydantic import (
    Field,
    SecretStr,
    ValidationError,
    field_validator,
    model_validator,
)
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    ENVIRONMENT: Literal["development", "test", "production"] = "development"

    DATABASE_URL: str = Field(repr=False)
    JWT_SECRET: str = Field(repr=False)

    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = Field(
        default=30,
        ge=1,
    )

    REFRESH_TOKEN_EXPIRE_DAYS: int = Field(
        default=30,
        ge=1,
    )

    REFRESH_COOKIE_NAME: str = "aic_refresh_token"
    REFRESH_COOKIE_SECURE: bool = False
    REFRESH_COOKIE_SAMESITE: Literal["lax", "strict", "none"] = "lax"
    REFRESH_COOKIE_DOMAIN: str | None = None

    CSRF_COOKIE_NAME: str = "aic_csrf_token"
    CSRF_HEADER_NAME: str = "X-CSRF-Token"

    CORS_ORIGINS: str = "http://localhost:3000"

    RATE_LIMIT_ENABLED: bool = True
    RATE_LIMIT_STORAGE_URI: str = Field(
            default="memory://",
            repr=False,
        )
    RATE_LIMIT_KEY_PREFIX: str = "ai-interview-copilot"

    RESUME_ANALYSIS_DAILY_LIMIT: str = "3/day"
    INTERVIEW_START_DAILY_LIMIT: str = "3/day"
    INTERVIEW_ANSWER_DAILY_LIMIT: str = "30/day"
    CODE_EXECUTION_DAILY_LIMIT: str = "50/day"
    INTERVIEW_COMPLETION_DAILY_LIMIT: str = "3/day"

    STORAGE_BACKEND: Literal["local", "s3"] = "local"
    LOCAL_STORAGE_DIR: str = "uploads/resumes"
    S3_BUCKET_NAME: str | None = None
    AWS_REGION: str | None = None

    # Self-host Piston for production traffic and point this URL at it.
    CODE_EXECUTION_API_URL: str = "http://localhost:2000/api/v2"
    CODE_EXECUTION_AUTH_TOKEN: SecretStr | None = None
    
    CODE_EXECUTION_TIMEOUT_SECONDS: int = Field(
        default=15,
        ge=1,
        le=120,
    )

    # Comma-separated providers, tried in order until one succeeds.
    AI_PROVIDER_CHAIN: str = "gemini"

    GEMINI_API_KEY: str | None = Field(
        default=None,
        repr=False,
    )
    GEMINI_MODEL: str = "gemini-3.5-flash-lite"

    GROQ_API_KEY: str | None = Field(
        default=None,
        repr=False,
    )
    GROQ_MODEL: str = "openai/gpt-oss-120b"

    OPENROUTER_API_KEY: str | None = Field(
        default=None,
        repr=False,
    )
    OPENROUTER_MODEL: str = "meta-llama/llama-3.3-70b-instruct:free"

    model_config = SettingsConfigDict(
        env_file=".env",
        extra="ignore",
        hide_input_in_errors=True,
    )

    @field_validator(
        "REFRESH_COOKIE_DOMAIN",
        "CODE_EXECUTION_AUTH_TOKEN",
        mode="before",
    )
    @classmethod
    def empty_optional_value_as_none(
        cls,
        value: object,
    ) -> object:
        if isinstance(value, str) and not value.strip():
            return None

        return value
    
    @field_validator("RATE_LIMIT_STORAGE_URI")
    @classmethod
    def validate_rate_limit_storage_uri(cls, value: str) -> str:
        normalized_value = value.strip()

        if not normalized_value:
            raise ValueError(
                "RATE_LIMIT_STORAGE_URI cannot be empty"
            )

        scheme = normalized_value.partition(":")[0].lower()

        supported_schemes = {
            "memory",
            "redis",
            "rediss",
            "redis+unix",
        }

        if scheme not in supported_schemes:
            raise ValueError(
                "RATE_LIMIT_STORAGE_URI must use memory, "
                "redis, rediss, or redis+unix"
            )

        return normalized_value

    @model_validator(mode="after")
    def validate_cookie_security(self) -> "Settings":
        if (
            self.REFRESH_COOKIE_SAMESITE == "none"
            and not self.REFRESH_COOKIE_SECURE
        ):
            raise ValueError(
                "REFRESH_COOKIE_SECURE must be true when "
                "REFRESH_COOKIE_SAMESITE is 'none'"
            )

        if (
            self.ENVIRONMENT == "production"
            and not self.REFRESH_COOKIE_SECURE
        ):
            raise ValueError(
                "REFRESH_COOKIE_SECURE must be true in production"
            )

        return self

    @model_validator(mode="after")
    def validate_storage_configuration(self) -> "Settings":
        if self.STORAGE_BACKEND == "s3":
            if not self.S3_BUCKET_NAME or not self.S3_BUCKET_NAME.strip():
                raise ValueError(
                    "S3_BUCKET_NAME must be configured when "
                    "STORAGE_BACKEND is 's3'"
                )

            if not self.AWS_REGION or not self.AWS_REGION.strip():
                raise ValueError(
                    "AWS_REGION must be configured when "
                    "STORAGE_BACKEND is 's3'"
                )

        return self


    @model_validator(mode="after")
    def validate_production_configuration(self) -> "Settings":
        if self.ENVIRONMENT != "production":
            return self

        self._validate_production_jwt()
        self._validate_production_cors()
        self._validate_production_rate_limiting()
        self._validate_production_ai()
        self._validate_production_code_execution()

        return self


    def _validate_production_jwt(self) -> None:
        secret = self.JWT_SECRET

        known_placeholders = {
            "secret",
            "test-secret",
            "your-secret-key",
            "your-super-secret-key",
            "change-me",
            "changeme",
            "change-me-to-a-long-random-secret",
        }

        if secret != secret.strip():
            raise ValueError(
                "JWT_SECRET must not contain surrounding whitespace"
            )

        if secret.lower() in known_placeholders:
            raise ValueError(
                "JWT_SECRET must not use a placeholder in production"
            )

        if len(secret.encode("utf-8")) < 32:
            raise ValueError(
                "JWT_SECRET must contain at least 32 bytes in production"
            )

        if self.JWT_ALGORITHM != "HS256":
            raise ValueError(
                "JWT_ALGORITHM must be HS256 under the current "
                "production signing configuration"
            )


    def _validate_production_cors(self) -> None:
        origins = self.cors_origins_list

        if not origins:
            raise ValueError(
                "CORS_ORIGINS must contain at least one production origin"
            )

        for origin in origins:
            if "*" in origin:
                raise ValueError(
                    "Wildcard CORS origins are not allowed in production"
                )

            try:
                parsed = urlsplit(origin)

                # Accessing port also validates its format and range.
                _ = parsed.port

            except ValueError:
                raise ValueError(
                    "CORS_ORIGINS contains an invalid origin"
                ) from None

            if (
                parsed.scheme != "https"
                or not parsed.hostname
                or parsed.username is not None
                or parsed.password is not None
                or parsed.path
                or parsed.query
                or parsed.fragment
                or any(character.isspace() for character in origin)
            ):
                raise ValueError(
                    "Production CORS origins must be explicit HTTPS origins "
                    "without credentials, paths, queries, or fragments"
                )


    def _validate_production_rate_limiting(self) -> None:
        if not self.RATE_LIMIT_ENABLED:
            raise ValueError(
                "RATE_LIMIT_ENABLED must be true in production"
            )

        try:
            parsed = urlsplit(self.RATE_LIMIT_STORAGE_URI)
            _ = parsed.port

        except ValueError:
            raise ValueError(
                "RATE_LIMIT_STORAGE_URI is invalid"
            ) from None

        if parsed.scheme not in {"redis", "rediss", "redis+unix"}:
            raise ValueError(
                "Production rate limiting requires shared Redis storage"
            )

        if parsed.scheme == "redis+unix":
            if not parsed.path:
                raise ValueError(
                    "Redis Unix socket path must be configured"
                )
        elif not parsed.hostname:
            raise ValueError(
                "Redis hostname must be configured"
            )

        if not self.RATE_LIMIT_KEY_PREFIX.strip():
            raise ValueError(
                "RATE_LIMIT_KEY_PREFIX must not be empty"
            )


    def _validate_production_ai(self) -> None:
        providers = [
            provider.strip().lower()
            for provider in self.AI_PROVIDER_CHAIN.split(",")
            if provider.strip()
        ]

        supported_providers = {
            "gemini": (
                self.GEMINI_API_KEY,
                self.GEMINI_MODEL,
            ),
            "groq": (
                self.GROQ_API_KEY,
                self.GROQ_MODEL,
            ),
            "openrouter": (
                self.OPENROUTER_API_KEY,
                self.OPENROUTER_MODEL,
            ),
        }

        placeholder_keys = {
            "test-key",
            "your-gemini-api-key",
            "your-groq-api-key",
            "your-openrouter-api-key",
            "change-me",
            "changeme",
        }

        if not providers:
            raise ValueError(
                "AI_PROVIDER_CHAIN must contain at least one provider"
            )

        if len(providers) != len(set(providers)):
            raise ValueError(
                "AI_PROVIDER_CHAIN must not contain duplicate providers"
            )

        for provider in providers:
            if provider not in supported_providers:
                raise ValueError(
                    "AI_PROVIDER_CHAIN contains an unsupported provider"
                )

            api_key, model = supported_providers[provider]

            if (
                not api_key
                or not api_key.strip()
                or api_key.strip().lower() in placeholder_keys
            ):
                raise ValueError(
                    f"An API key must be configured for provider '{provider}'"
                )

            if not model or not model.strip():
                raise ValueError(
                    f"A model must be configured for provider '{provider}'"
                )

    def _validate_production_code_execution(self) -> None:
        try:
            parsed = urlsplit(self.CODE_EXECUTION_API_URL)

            # Validate the configured port format and range.
            _ = parsed.port

        except ValueError:
            raise ValueError(
                "CODE_EXECUTION_API_URL is invalid"
            ) from None

        if (
            parsed.scheme != "https"
            or not parsed.hostname
            or parsed.username is not None
            or parsed.password is not None
            or parsed.query
            or parsed.fragment
            or any(
                character.isspace()
                for character in self.CODE_EXECUTION_API_URL
            )
        ):
            raise ValueError(
                "CODE_EXECUTION_API_URL must be a valid HTTPS endpoint "
                "without credentials, query parameters, or fragments "
                "in production"
            )

        if not self.CODE_EXECUTION_AUTH_TOKEN:
            raise ValueError(
                "CODE_EXECUTION_AUTH_TOKEN must be configured in production"
            )

        if not self.CODE_EXECUTION_AUTH_TOKEN.get_secret_value().strip():
            raise ValueError(
                "CODE_EXECUTION_AUTH_TOKEN must not be empty"
            )

    @property
    def cors_origins_list(self) -> list[str]:
        return [
            origin.strip()
            for origin in self.CORS_ORIGINS.split(",")
            if origin.strip()
        ]


def load_settings() -> Settings:
    try:
        return Settings()

    except ValidationError as exc:
        safe_errors = []

        for error in exc.errors(
            include_url=False,
            include_context=False,
            include_input=False,
        ):
            field = ".".join(
                str(part)
                for part in error["loc"]
            ) or "configuration"

            error_type = error["type"]

            safe_errors.append(
                f"{field}: {error_type}"
            )

        raise RuntimeError(
            "Application configuration validation failed:\n"
            + "\n".join(
                f"- {error}" for error in safe_errors
            )
        ) from None


settings = load_settings()