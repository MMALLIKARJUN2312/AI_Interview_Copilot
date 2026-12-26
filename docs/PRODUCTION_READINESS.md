# AI Interview Copilot — Production readiness

**Status:** Proposed engineering baseline; not a production certification  
**Scope:** Web, API, database, cache, AI integrations, execution service, infrastructure and operating process  
**Owners:** Repository maintainer (initially); assign named service, security and operations owners before public launch.

## 1. Purpose

This document is the entry point for the transition from a working application to a reliable, secure and operable service. Do not consider an item complete solely because its code was merged. Completion requires reproducible evidence, an owner and documented recovery behavior.

## 2. Baseline and evidence

Last inspected repository snapshot: `ca65e44f79382f407f36713a9b1e89bdfb271fb7`. This is a historical baseline, not a claim about the current HEAD. Revalidate before changing code.

- [CI run #195](https://github.com/MMALLIKARJUN2312/AI_Interview_Copilot/actions/runs/51814143904): backend tests, fresh Postgres migrations, dependency security, frontend checks/build and Docker builds passed at that snapshot.
- [CodeQL run #161](https://github.com/MMALLIKARJUN2312/AI_Interview_Copilot/actions/runs/51814143867): passed at that snapshot.
- Python dependency locking with uv, generated runtime requirements, production configuration validation and automated dependency updates existed.
- Docker builds are exercised in CI. A successful image build does not establish that containers start, communicate securely, survive failures or can be deployed and rolled back.
- Production Compose at the baseline published API and web ports, ran migrations during API startup, and relied on externally configured dependencies. Verify the actual file and environment before implementing changes.
- No production load test, successful restore, security assessment, deployment or incident exercise is established by this baseline.

## 3. Documentation map

| Document | Purpose |
|---|---|
| [Production architecture](PRODUCTION_ARCHITECTURE.md) | Target topology, boundaries, deployment and scaling decisions |
| [Implementation roadmap](PRODUCTION_IMPLEMENTATION_PLAN.md) | Ordered improvements with acceptance criteria |
| [Security and threat model](SECURITY_THREAT_MODEL.md) | Assets, attacker paths, controls and privacy obligations |
| [Release gates](RELEASE_GATES.md) | Measurable go/no-go checks, CI and service objectives |
| [Operations runbook](runbooks/production-operations.md) | Deploy, rollback, incident response and recovery |
| [ADR 0003](adr/0003-production-network-isolation.md) | Proposed production network isolation decision |
| [Commit plan](PRODUCTION_COMMIT_PLAN.md) | Atomic changes and conventional commit messages |

Existing README, deployment guide, system design and ADRs 0001–0002 remain in place. Treat these new documents as target-state specifications until the corresponding implementation is verified. When integrating, add links from the existing README and deployment guide; do not overwrite their content. Update contradictory instructions in the same commit as the relevant implementation.

## 4. Readiness assessment

Use the rubric below instead of an unsupported single score. Each dimension is rated 0 (absent), 1 (designed), 2 (implemented), 3 (automatically verified), 4 (verified in staging under representative failure/load), 5 (operated in production with reviewable evidence). Mark uninspected dimensions Unknown, not zero. A normalized score is the mean of all dimension ratings multiplied by two, only after all dimensions are assessed. Launch-blocking gaps override the score.

| Dimension | Historical evidence | Evidence still required |
|---|---|---|
| Build and dependency reproducibility | CI and lockfile practices observed | Drift and image provenance checks |
| Security and privacy | Configuration validation, scanning | Threat review, auth isolation tests, secret rotation, execution isolation |
| Deployment | Image builds | Staging deploy, startup, traffic routing, rollback |
| Persistence | Fresh DB migration CI | Upgrade tests, restore drill, retention controls |
| Reliability | Tests passed | SLOs, fault tests, incident exercise |
| Performance and capacity | Unverified | Representative workloads, bottleneck analysis |
| AI safety and quality | Unverified | Versioned evaluation dataset, regression gates and cost caps |
| Observability | Unverified | Metrics, traces, actionable alerts and redaction |
| Maintainability | ADRs and workflows observed | Ownership, test quality, runbooks and release process |
| Enterprise governance | Unverified | Access reviews, data handling, audit and evidence |

A 10/10 target is an evidence-based aspiration, not a promise of zero bugs, unlimited scalability or legal compliance.

## 5. Launch policy

Public launch must wait until all mandatory gates in [Release gates](RELEASE_GATES.md) pass. Unsafe code execution, cross-user data access, credential exposure, unverified backups and uncontrolled provider spending are release blockers. Features not ready for public use must be disabled server-side.

## 6. Working agreement

- One bounded improvement at a time; review and test before the next.
- Keep runtime changes, dependency locks and generated artifacts consistent.
- Preserve the current stack unless a measured need justifies migration.
- The local developer uses Windows without Docker; local native tests and GitHub-hosted container checks are the supported workflow.
- No paid infrastructure or provider calls are assumed for ordinary pull requests.
- Maintain an evidence record per release: commit SHA, image digests, CI URL, staging results, migration revision, risk approvals and rollback target.
- Review this index when architecture, data handling or operational ownership changes.
