# Release gates and service objectives

**Status:** Proposed policy. Numeric thresholds below are initial engineering targets, not measured performance or customer guarantees. The maintainer must approve the workload and thresholds before treating them as release criteria.

## 1. Release evidence

Record commit SHA, immutable image digests, environment, migrations/revision, CI URLs, security reports, evaluation dataset versions, staging checks, backup/restore evidence, rollback target, known risks and approver. Keep sensitive evidence in access-controlled storage, not public repository logs.

| Gate | Required evidence | Block when |
|---|---|---|
| Source and dependencies | Locked installs, requirements drift check, lint, types, tests, build, reviewed change | Any required check fails |
| Supply chain | Dependency and image scanning, secret scan, SBOM/provenance as implemented, reviewed Actions pins and scoped privileges | Exposed secrets, exploitable critical/high findings or missing review |
| Runtime | Hosted container startup, health, correct network topology, graceful shutdown | Missing readiness or unintended public ports |
| Persistence | Fresh and upgrade migrations, schema compatibility, restore drill | Migration fails or restore is unverified |
| Security and privacy | Owner-isolation/auth tests, threat review, applicable retention/deletion tests | Any launch-blocking security or privacy gap |
| AI / execution | Evaluation report, quotas, provider failure handling; sandbox review if execution enabled | Uncontrolled spend, leakage or unsafe execution enabled |
| Staging deployment | Same image digest, HTTPS/route tests, synthetic critical journey, rollback rehearsal | Failed smoke or rollback |
| Capacity and reliability | Repeatable workload, latency, errors, saturation and recovery report | Approved thresholds missed |
| Operations | Named owner, accessible telemetry, alert routing, incident and recovery runbook | Unowned/undetectable critical failure |

Mandatory for public production: all applicable gates. For non-applicable gates document why (e.g. a risky feature is disabled in server-side configuration and tested). A protected branch should require CI checks and reviewed changes; actual repository settings must be verified separately. Avoid using elevated privileges or disabling required checks to unblock an ordinary PR.

## 2. Test pyramid and CI tiers

- PR: deterministic unit tests, integration with disposable DB/cache as needed, migrations, auth/ownership, frontend lint/type/build, dependency drift/audits, container builds and safe smoke tests. Use fixtures/stubs instead of real personal data or paid services.
- Main/release: immutable image publication, SBOM/provenance and vulnerability assessment; run critical browser journeys and staging smoke on the promoted digest.
- Scheduled: dependency rescans, deeper security checks, load tests at controlled frequency, backup restoration and provider evaluation with explicit budget.
- Production: environment approval, deployment health, monitored rollout and rollback criteria. CI success alone is not CD or production validation.

Keep workflows least-privileged; default repository token read-only, grant write only to specific publishing jobs. Verify supported upstream Action versions and pin reviewed commits. Do not pass production secrets to untrusted PR jobs. Collect useful logs and clean up ephemeral services even on failure.

## 3. Initial service-level objectives

| Indicator | Proposed objective | Measurement |
|---|---|---|
| Core request success | 99.9% over rolling 30 days | Successful eligible requests / eligible requests; include timeouts and server failures; exclude legitimate invalid requests; count infrastructure-induced throttles as failures |
| Core non-AI API latency | p95 ≤ 300 ms, p99 ≤ 1 s | Ingress end-to-end, fixed workload, warm state; publish cold-start results separately |
| Core web journey | p95 ≤ 2.5 s LCP on agreed representative client/network | Browser telemetry and controlled tests |
| AI availability and latency | ≥ 99% eligible completion; provisional p95 first token ≤ 5 s for streamed responses | Separate per provider/task; non-streaming completion deadline defined per task; include provider timeout and invalid output |
| Restore point | RPO ≤ 24 h initially | Compare recovered latest committed state with simulated loss point |
| Restore time | RTO ≤ 4 h initially | From incident declaration to verified availability |
| Security isolation | 0 known unauthorized accesses in regression suite | Cross-user access tests and reviewed security evidence |

AI route SLOs are tracked separately from core API latency; neither hides failures from critical user journey reporting. For 99.9% service availability, the nominal 30-day time-based budget is approximately 43.2 minutes; request-based budgets are 0.1% of eligible requests and are calculated separately.

## 4. Capacity baseline

Proposed starting profile for a small launch: 20 concurrent active users, 10 core requests/sec sustained for 15 minutes, a controlled burst of 30 requests/sec for 2 minutes and 3 simultaneous AI jobs using deterministic provider stubs. This is a test hypothesis, not proven capacity; adjust to real demand. Seed realistic synthetic dataset sizes and describe endpoint mix, document/vector sizes, network conditions, warmup, instance sizes and sample counts. Collect p50/p95/p99, errors, CPU, memory, DB connections, pool wait, queue depth where used, and cache behavior. Test AI load separately using cost-capped representative provider calls in staging with authorization.

Pass initial latency objectives at steady load, no unexpected 5xx or data corruption, and recovery after burst. Investigate bottlenecks using traces/query plans. Do not approve a test that hides failures with retries.

## 5. AI quality gate

Start with a versioned, labeled synthetic dataset covering ordinary and edge cases; proposed minimum 100 representative examples per enabled task (expand where risk warrants). Use deterministic rubric and reviewed human labels. Suggested initial thresholds, to be confirmed per task:

- ≥ 95% schema-valid outputs across evaluated generation tasks.
- ≥ 90% acceptable practice-feedback outputs under a documented correctness/relevance rubric.
- ≥ 95% correct evidence attribution for claims required to be grounded in input material.
- Zero observed cross-user leaks, credential disclosures or tool-policy bypasses on the mandatory adversarial suite. Zero observed failures is not proof of zero residual risk.
- No regression beyond agreed tolerance compared with last approved model/prompt version; report sample counts, uncertainty and failure examples.
- Cost per successful task and total token usage stay within configured budget.

Track provider, model version, prompt version and dataset version. Separate confidence from correctness. Do not treat AI scores as validated hiring predictions. Disable or constrain a feature when it fails a safety gate.

## 6. Release decision

Approve only after evidence review. Initial rollout must be monitored with explicit stop triggers: unexpected auth isolation violation, data corruption, budget runaway, persistent readiness failure or material error-rate/latency regression. The release owner stops further rollout, follows the operations runbook and restores a compatible version or rolls forward safely. Review SLOs after real telemetry; do not market targets as contractual SLAs.
