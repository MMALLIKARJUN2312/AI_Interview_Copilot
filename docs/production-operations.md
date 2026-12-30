# Production operations runbook

**Status:** Template for the target deployment. Commands in this runbook are illustrative until actual Compose manifest, service names, health routes and cloud platform are confirmed. Never execute destructive commands with assumptions.

## 1. Ownership and prerequisites

Assign release owner, incident lead, database owner, security contact and backup owner before public service. A small team may share roles but must provide explicit availability and escalation. Maintain an access-controlled inventory of actual deployment hosts, dashboards, artifact registry, backup location, environment secrets and emergency contact methods. Do not publish credentials or sensitive endpoints here.

Before deployment: approve release gates; confirm target environment, image digests and compatible migration revision; validate backups and the last restore drill; confirm available capacity; record last known good version and compatibility window. Use staging first.

## 2. Deployment procedure

1. Verify CI and release approvals at the intended SHA. Verify artifact digest and scan/provenance evidence.
2. Record active version and migration revision. Confirm database backup/PITR coverage and recovery plan.
3. Validate deployment config using environment-scoped credentials. Do not print resolved secret values in logs.
4. Pull approved immutable images. Run the one-shot migration step once, with exclusive release coordination. Stop on failure and investigate state. Do not retry a failed non-transactional migration blindly.
5. Start/update application services only after successful schema compatibility checks. Confirm readiness before admitting traffic.
6. Verify external HTTPS, health, login, authorization, synthetic key user journey and approved dependency access. Confirm persistence services are not publicly reachable.
7. Observe errors, latency, saturation, AI usage and logs during rollout. Compare against the last healthy release.
8. Record outcome, evidence links and active digests. Close release only when predefined observation criteria pass.

Illustrative Linux operator commands, AFTER implementation and mapping to actual service names:

```bash
# Set COMPOSE_FILE to the reviewed production manifest path.
docker compose -f "$COMPOSE_FILE" config --quiet
docker compose -f "$COMPOSE_FILE" ps
docker compose -f "$COMPOSE_FILE" logs --tail=100 api
```

Logs may contain sensitive information until redaction is verified; access them through approved channels only. These commands are for deployment infrastructure or hosted CI, not the Windows developer's machine.

## 3. Rollback

Stop rollout and review database compatibility with last known good image. Revert to known digests only if the current schema and data support that version; never automatically downgrade Alembic. Use expand/contract migrations so old and new versions coexist when possible. If incompatible, coordinate a safe roll-forward fix or controlled recovery decision. Database restore can lose writes; require impact assessment, approval and communication. Never delete volumes or use Compose down -v in production. Re-run smoke and health checks; document the decision.

## 4. Incident response

| Priority | Examples | Initial response |
|---|---|---|
| SEV1 | Suspected data exposure, corruption, complete service outage or uncontrolled resource/cost abuse | Page owner immediately, contain, preserve evidence, coordinate incident lead |
| SEV2 | Major partial outage, severe latency or provider failure | Notify owner promptly, degrade safely, investigate dependency and recent changes |
| SEV3 | Limited feature regression or non-critical failure | Record ticket, mitigate and schedule fix |

Proposed incident process: identify → assess → contain → recover → verify → review. Keep a timestamped incident timeline, owner, impact, actions and evidence. Communicate user impact without speculating or exposing private information. Consult applicable notification duties through qualified review. After recovery, document contributing factors, preventive actions with owners and deadlines, and add regression tests.

## 5. Failure playbooks

### API or web unhealthy
Inspect readiness and restart history, recent deployment, process memory/CPU, configuration, DB/cache connectivity and proxy route diagnostics. Compare current digest/revision to last healthy. Avoid restart loops; rollback if compatible. Verify outside ingress.

### Database unavailable or slow
Check managed service/host status, connection pool pressure, disk, locks and slow-query traces. Reduce traffic or disable heavy workloads if needed. Do not increase connections without a database budget. For restore, use a separate destination first; do not overwrite the active database.

### Redis unavailable
Alert and prevent silent rate-limit bypass. Apply documented fail-closed or bounded degraded mode for protected routes; preserve durable records in Postgres. Restore connectivity and verify cross-worker limits and cache namespaces. Do not flush a shared Redis instance.

### AI provider degraded
Open circuit or degrade explicitly where implemented, honor deadlines, stop duplicate retries, verify quota/budget and provider status. Use only approved fallbacks compatible with privacy and output requirements. Inform users of unavailability rather than fabricating answers.

### Code execution suspected unsafe
Disable execution server-side, stop new submissions, isolate affected execution service and preserve audit evidence. Investigate exposure of credentials/host access; rotate potentially compromised secrets. Re-enable only after isolation controls are verified.

### Credential exposure
Revoke/rotate affected credentials, invalidate relevant sessions, assess scope and audit activity. Prevent new exposure in CI/logs, scrub access-controlled stores according to policy and document incident. Removing a Git commit does not revoke a secret.

## 6. Backup and restore exercise

Define backup frequency and retention from approved RPO, use encrypted backups and independent storage/access controls, monitor failures, document encryption key recovery. Include database and any persistent object store; verify vector extensions and required versions. Redis is recoverable ephemeral state only if no durable workload depends on it; document otherwise.

At least quarterly initially, restore into a fresh isolated environment, time recovery, verify schema revision, representative row counts, integrity, vector search, sample authorized access and object references. Reconcile deletion requests made after the restore point. Destroy test restore data by approved process after the drill. Record measured RPO/RTO, gaps and next action. Backups are not proven recoverable until restoration is tested.

## 7. Operational cadence

- Each release: gates, evidence, rollback target, smoke and monitoring.
- Weekly: dependency findings, alert quality, recurring errors, quotas and usage.
- Monthly: access and cost review, SLO/error-budget review, backlog priority.
- Quarterly: restore and incident exercise, security threat review and runbook rehearsal.
- On architectural/data changes: update diagrams, ADRs, data map and risk register.

Cadence is a proposal; align it to actual staffing, risk and service commitments.
