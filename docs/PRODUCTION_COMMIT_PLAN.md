# Production commit plan

Use Conventional Commits. Prefer one reviewable behavior change per commit; test and document each. Do not commit secrets, personal data, generated caches or vendor directories. Keep generated dependency files in the same commit as their authoritative lock/manifest. The following new documentation filenames are exact; future implementation file paths must be confirmed against HEAD.

## Documentation delivery (commit first)

Copy the supplied docs directory into the repository without replacing existing documents. Check for filename/ADR collisions first. Stage all eight files in one coherent documentation commit so references are never dangling:

```powershell
git status --short
git add docs/PRODUCTION_READINESS.md docs/PRODUCTION_ARCHITECTURE.md docs/PRODUCTION_IMPLEMENTATION_PLAN.md docs/SECURITY_THREAT_MODEL.md docs/RELEASE_GATES.md docs/runbooks/production-operations.md docs/adr/0003-production-network-isolation.md docs/PRODUCTION_COMMIT_PLAN.md
git diff --cached --stat
git diff --cached --check
git diff --cached
git commit -m "docs(production): establish readiness architecture and release standards"
```

Optionally, after checking existing README and deployment guide, add concise links to the readiness index in a separate change:

```powershell
git add README.md docs/DEPLOYMENT.md
git diff --cached --check
git commit -m "docs(navigation): link production readiness documentation"
```

Only stage the second change after editing those files. Review the staged diff to avoid unrelated work. Push the chosen feature branch and open a PR using the existing repo workflow; do not push directly to main if it is protected.

## Improvement 003 — proposed scoped implementation commits

| Step | Commit message | Expected file/change areas |
|---|---|---|
| 003.2 | `fix(deploy): isolate persistence and restrict production ingress` | Production Compose manifest; ingress config; relevant env example/URL settings; topology regression checks |
| 003.3 | `feat(cache): enforce shared production rate limiting` | Redis integration/config, rate limiter tests, env example; private cache configuration |
| 003.4 | `refactor(deploy): run database migrations as a release job` | Compose manifest, API startup/entrypoint, migration gate and compatibility tests |
| 003.5 | `fix(container): harden runtime permissions and health checks` | API/web Dockerfiles, health routes, Compose limits, runtime tests |
| 003.6 | `ci(containers): verify production topology and service startup` | Existing CI workflow, smoke/test scripts and synthetic fixtures |
| 003.7 | `docs(deploy): document verified production deployment and rollback` | README, deployment guide, architecture/runbook and ADR evidence |

003.1 is covered by the initial docs proposal; ADR acceptance occurs only after verification. Add focused test changes to behavior commits even if the dedicated hosted CI job comes later. If an atomic commit requires inseparable config and test changes, keep them together. Do not stage unmodified paths simply because they appear here.

## Later improvements (one or more commits as justified)

| ID | Suggested commit message |
|---|---|
| 004 | `ci(security): enforce reviewed actions and dependency drift checks` |
| 005 | `ci(release): promote immutable verified images through staging` |
| 006 | `fix(auth): harden session lifecycle and request protections` |
| 007 | `fix(authz): enforce resource ownership and retrieval isolation` |
| 008 | `fix(storage): validate uploads and restrict object access` |
| 009 | `feat(execution): enforce isolated and bounded code execution` |
| 010 | `perf(database): optimize verified query paths and pool budgets` |
| 011 | `feat(recovery): automate backup verification and restore drills` |
| 012 | `feat(privacy): enforce data retention and deletion workflows` |
| 013 | `feat(observability): instrument redacted service telemetry` |
| 014 | `feat(providers): enforce deadlines and safe fallback policies` |
| 015 | `feat(quotas): enforce AI usage and spending limits` |
| 016 | `test(ai): gate model and prompt changes with quality evaluations` |
| 017 | `feat(jobs): add durable processing and idempotent retries` |
| 018 | `fix(web): improve accessibility and failure recovery` |
| 019 | `feat(api): stabilize contracts and pagination` |
| 020 | `test(performance): establish workload and capacity baselines` |
| 021 | `feat(reliability): validate replica scaling and failover` |
| 022 | `feat(enterprise): enforce tenant boundaries and admin roles` |
| 023 | `feat(infra): define reproducible environments and policies` |
| 024 | `docs(operations): establish incident and risk management practices` |
| 025 | `docs(release): record launch readiness and rollout evidence` |

These are planned titles, not a record of commits that already exist.

## Pull request template (suggested content)

- Problem / improvement ID
- Changes and non-goals
- Relevant affected files and architecture decision
- Tests run locally and hosted CI evidence
- Security, privacy, cost and performance implications
- Migration compatibility, rollout and rollback
- Open risks and explicit acceptance results

A failed test is a blocker to investigate, not a reason to disable the check. Keep Windows native development supported; container verification happens on hosted CI.
