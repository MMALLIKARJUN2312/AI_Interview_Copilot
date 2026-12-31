# Production implementation roadmap

**Status:** Proposed backlog. Sequence is intentional; validate dependencies against HEAD before starting. Existing improvements 001 (configuration validation) and 002 (reproducible dependencies) are the historical baseline; do not reimplement them blindly.

## Improvement 003 — Safe production deployment (next)

| Step | Implementation | Acceptance evidence |
|---|---|---|
| 003.1 | Document actual deployment topology and agree on ADR 0003. Inspect Compose, Dockerfiles, route configuration, config validators and CI. | No assumptions about file names or ingress; architecture reviewed. |
| 003.2 | Isolate persistence networks; bind web/API to loopback for host proxy; configure HTTPS ingress, trusted proxy and application URLs. | CI topology assertions and staging HTTPS/deny-access checks. |
| 003.3 | Provision or configure shared Redis; preserve production validation; test atomic rate limiting and Redis outage behavior. | Cross-worker limit tests; no public cache port; no silent bypass. |
| 003.4 | Move Alembic migration from API boot to a one-shot release job; gate application readiness on schema compatibility. | Fresh and existing database upgrade tests; API replicas do not perform DDL. Migration failure stops release. |
| 003.5 | Harden runtime users, permissions, health probes, shutdown and resource limits without breaking dependencies. | Image/runtime inspection; startup, restart and shutdown smoke tests. |
| 003.6 | Extend hosted CI with Compose config validation, image startup, API/web probes, dependency checks and failure diagnostics. | CI runs on Linux with Docker; Windows developer requires no Docker. |
| 003.7 | Update existing deployment/README docs, record acceptance evidence and rehearse staged deployment. | Reproducible instructions and approved ADR; no live deployment claim without evidence. |

### 003.2 implementation recipe

1. Read the actual production Compose file, identify service names and current volumes, port mappings and external dependencies. Preserve names/volume data and note any image entrypoint assumptions.
2. Add an internal persistence network containing DB and authorized clients; keep an application network with egress. Connect API to both, web only to application network. Connect the migration job when introduced.
3. Remove DB/cache host publications if present. Bind API/web to loopback for host-installed TLS proxy. If deployment uses a container/managed proxy, use the equivalent private ingress topology instead.
4. Verify server-side vs browser API URLs, cookie settings, CORS, stream handling and proxy trust. Make configuration explicit; do not commit actual credentials.
5. Add a CI check reading resolved Compose configuration with synthetic, non-secret environment values. Assert target network membership, no public DB/cache bindings, and runtime dependencies as applicable.
6. In a hosted Linux job with Docker, start safe test containers using local synthetic dependencies and stubs. Probe readiness, prove intended connectivity and isolate DB from unauthorized web clients. Capture diagnostics on failure, suppress sensitive configuration and always remove test resources.
7. In staging, prove TLS and ingress behavior from outside the host, and confirm legitimate provider egress. Do not treat loopback binding as proof of cloud firewall policy.
8. Merge only with CI green and document deployment limitations. Stage 003.2 does not by itself establish production readiness.

Use exact checked-out file paths when implementing, not guessed filenames. Likely change areas: production Compose manifest, environment templates, web/API URL settings (only if required), proxy config and GitHub Actions workflow. No infrastructure purchase or real credential changes without confirmation.

## Ordered subsequent improvements

| ID | Scope | Acceptance evidence |
|---|---|---|
| 004 | CI governance: reliable required checks, least-privilege workflow tokens, compatible SHA-pinned Actions, dependency export drift remediation | Branch protection verified; no unaudited workflow changes; all dependency checks reproducible |
| 005 | Immutable staging/release pipeline: image digest, SBOM, scan, provenance, deployment approvals, rollback | Promote same digest, successful staging deploy and rollback drill |
| 006 | Authentication and session hardening: cookie policy, CSRF where applicable, expiration, logout, account recovery, throttling | Auth/session abuse tests; secret rotation rehearsed |
| 007 | Resource authorization and ownership: object-level auth across API, uploads, exports and vector/RAG queries | Cross-user denial matrix covers every sensitive action |
| 008 | Safe file uploads and storage: type/size validation, parsing limits, private access, short-lived URLs, deletion | Malformed/oversized upload and direct-object access tests |
| 009 | Code execution security: isolated workers, no secrets/network by default, quotas and disposal | Reviewed isolation threat model and hostile workload tests; otherwise feature remains disabled |
| 010 | Database integrity and migration safety: constraints, transactions, indexes, pool budgets, expand/contract changes | Fresh/upgrade/rollback compatibility tests and query baseline |
| 011 | Backups and disaster recovery: encrypted backups/PITR as appropriate, restore verification, off-host copies | Timed restore meets approved RPO/RTO |
| 012 | Privacy and lifecycle: data inventory, notice/consent, retention/deletion and vendor handling | End-to-end deletion/restore reconciliation; legal review for launch jurisdictions |
| 013 | Observability: structured redacted logs, metrics, trace correlation, service dashboard and alert ownership | Incident simulation identifies a failing dependency with no sensitive payload leakage |
| 014 | Provider reliability: error handling, deadlines, retries, cancellation and fallback | Mocked outage/timeout/fallback tests; no duplicate non-idempotent effects |
| 015 | AI spend and quotas: usage accounting, rate limits, per-user and global spend caps | Concurrent limit tests; abuse stops at configured budget |
| 016 | AI quality and security evaluation: grounded feedback, evaluation datasets, prompt injection, output schemas, versioned prompts | Regression evaluation report meets approved quality thresholds |
| 017 | Async processing where needed: durable job states, idempotency, cancellation, retries and dead-letter handling | Kill/restart tests; accepted jobs are not silently lost |
| 018 | Frontend resilience and accessibility: error/loading states, cancellation, keyboard, responsive layouts, auth expiry | Critical browser E2E and accessibility checks |
| 019 | API contracts: versioning, stable errors, OpenAPI compatibility, pagination and idempotency for relevant writes | Contract diff and integration tests |
| 020 | Performance engineering: workload model, baseline, query/index tuning, caching and streaming | Repeatable p95/p99 and saturation reports at approved load |
| 021 | Reliability and HA: independent failure domains, external state, load balancing, failover | Recovery and scale tests; SLO evidence |
| 022 | Enterprise administration only if required: tenants, RBAC, audit, admin access review, SSO | Verified tenant isolation, least privilege and identity lifecycle tests |
| 023 | Enterprise delivery: IaC, reproducible environments, policy enforcement and cost budgets | Drift detection, staging recreation and cost review |
| 024 | Operational governance: on-call, incident severity, dependency/vendor review, risk register, security contact | Incident exercise, reviewed launch checklist and ownership |
| 025 | Launch readiness review and controlled rollout | All mandatory release gates met; approvals and evidence recorded |

Security-critical items may preempt the sequence. A staging release may occur before later items only when risky features are disabled and data is synthetic. Public release requires all relevant mandatory gates regardless of roadmap order. Enterprise-specific features should follow validated requirements rather than speculative complexity.

## Workflow without Docker

From a clean checkout on Windows (adjust paths/scripts if HEAD differs), use the existing native toolchain:

```powershell
cd server
uv lock --check
uv sync --locked --group dev
uv run --locked --group dev python -m pytest -q
cd ..
```

If dependencies change, use the repository's documented uv export settings and commit the lock plus generated runtime requirements together. Historical export command:

```powershell
uv export --locked --no-dev --no-emit-project --no-header --format requirements.txt --output-file requirements.txt
```

Run this from the backend directory. Verify the actual workflow's export comparison. For the frontend, use the directory containing its committed package-lock.json and run:

```powershell
npm ci
npm run lint
npx tsc --noEmit
npm run build
```

Confirm scripts against package.json first. Native Postgres/Redis integration may use dedicated test databases/instances if needed, never existing personal/production databases. GitHub-hosted runners handle Docker build and container smoke tests. Mock paid services in PR checks. Review all required checks before merging; do not bypass failures.

## Definition of done per improvement

- Clear problem, assumptions, scope, non-goals and acceptance criteria.
- Minimal focused diff with new regression tests and no unrelated refactor.
- Existing tests, relevant security checks and hosted CI pass at the exact commit.
- Documentation and configuration examples agree with implemented behavior.
- Migration and rollback risks recorded; no accidental public exposure or credential leakage.
- Conventional commit and PR summary link implementation evidence.
- Open risks remain visible and launch blockers cannot be waived by a numerical score.
