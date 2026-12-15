# ADR-0001: Fail-fast production configuration validation

## Status

Accepted

## Context

The application supports development, test, and production environments.

Development defaults include in-memory rate limiting, local storage, and local code execution endpoints.

These defaults are useful for local development but can introduce security and reliability risks when accidentally used in production.

## Decision

Enforce production configuration invariants through Pydantic Settings.

Reject unsafe or incomplete production configurations before the application begins accepting requests.

Production requires:

- Secure authentication configuration.
- Explicit HTTPS CORS origins.
- Shared rate-limit storage.
- Enabled rate limiting.
- Valid AI provider configuration.
- Authenticated HTTPS code execution.
- Complete configuration for selected storage backends.

Production Docker Compose explicitly selects production mode.

Validation errors must avoid exposing sensitive inputs.

## Alternatives considered

### Documentation-only enforcement

Rejected because documentation does not prevent incorrectly configured deployments.

### Deployment-script-only validation

Rejected as the sole mechanism because the backend may also be deployed outside Docker Compose.

### Application-level validation

Accepted because it provides consistent enforcement across supported deployment environments.

## Consequences

### Positive

- Unsafe configurations fail before accepting traffic.
- Configuration requirements are centrally enforced.
- Production deployment behavior is more predictable.
- Development and testing remain lightweight.

### Negative

- Production deployments require additional infrastructure.
- Incorrect environment values can prevent startup.
- Existing production environments must be updated before deploying the new configuration policy.

## Limitations

Configuration validation does not establish external service availability, credential validity, network isolation, or sandbox security.

Those requirements are handled through readiness checks, deployment controls, integration tests, and subsequent security improvements.
