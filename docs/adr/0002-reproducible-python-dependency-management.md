# ADR-0002: Reproducible Python dependency management

## Status

Accepted

## Context

Backend dependencies were previously declared in requirements.txt
with incomplete version constraints.

Local development, CI and Docker could independently resolve
different dependency versions.

This reduced build reproducibility and increased regression risk.

## Decision

Adopt uv for backend dependency management.

Use pyproject.toml for direct dependency declarations and
uv.lock for the resolved dependency graph.

Separate runtime, development and dependency-audit requirements.

Retain requirements.txt as a generated compatibility export
for deployment environments that use pip.

Production Docker builds must install runtime dependencies
from the committed lockfile.

CI must validate lockfile consistency, verify the generated
requirements export and audit runtime dependencies.

## Alternatives considered

- Manually pinned requirements.txt.
- pip-tools.
- Poetry.
- uv.

uv was selected for its integrated project environment,
dependency resolution, lockfile and Docker integration.

## Consequences

Positive:

- Consistent dependency resolution.
- Improved deployment reproducibility.
- Smaller runtime dependency surface.
- Automated dependency verification.
- Improved build caching opportunities.

Negative:

- Developers must install uv.
- Dependency changes require lockfile updates.
- Compatibility exports must be regenerated.
- Initial dependency resolution may require compatibility fixes.

## Limitations

Locked Python dependencies do not guarantee fully reproducible
container images.

Python base images, operating-system packages, native build
dependencies and other deployment artifacts require additional
supply chain controls.
