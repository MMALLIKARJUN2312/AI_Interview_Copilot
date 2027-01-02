# Production architecture

**Status:** Target design (proposed). Confirm the existing repository paths and product features before implementation.

## 1. Architectural principles

Keep the Next.js web application, FastAPI API and PostgreSQL/pgvector persistence. Use Redis for shared rate-limit state and, where justified, ephemeral coordination. Keep domain logic independent of provider SDKs and deployment details. Do not introduce Kubernetes, sharding or multiple services without measured need.

## 2. Deployment topology

Initial reference: a Linux VM running Compose, with a host TLS reverse proxy; alternatively use equivalent managed ingress and a managed container platform. Local Windows development does not require Compose.

```mermaid
flowchart LR
    U[Browser] -->|HTTPS| E[TLS reverse proxy]
    E -->|loopback| W[Next.js web]
    E -->|loopback API route| A[FastAPI API]
    W -->|server-side requests| A
    A -->|private network| D[(PostgreSQL / pgvector)]
    A -->|authenticated TLS when remote| R[(Shared Redis)]
    A -->|approved outbound HTTPS| L[AI providers]
    A -->|approved outbound HTTPS| S[Object storage if enabled]
    A -->|authenticated private client| X[Isolated execution service]
    M[One-shot migration job] --> D
    A --> O[Telemetry collector]
    W --> O
```

The browser must use public URLs (prefer same-origin routing); Docker service hostnames are only for server-side code. Choose and test the exact API route, including path-prefix handling, streaming, upload size and forwarded headers. Do not silently change existing frontend API contracts.

| Component | Exposure | Persistent state |
|---|---|---|
| TLS proxy | Public TCP 443; 80 for redirect/challenge if needed | TLS configuration |
| Web | Host loopback only on VM reference | None |
| API | Host loopback only on VM reference | None |
| Postgres | No host port publication | Managed backups or named volume |
| Redis | No public endpoint; shared instance | Depends on supported use; not primary record |
| Migration job | No listener | Database schema revision |
| Code execution | Dedicated isolation boundary; no public direct access | Disposable workspace |

Use a database-only internal network for API/migrations/database, and a separate egress-capable application network for services that must call external providers. Web must not join the DB network. If Redis is self-hosted, place it on a private network with only authorized clients; prefer managed Redis for production when available. A Docker internal network is not a substitute for authorization or host/cloud firewall rules. API egress remains necessary, but restrict outbound destinations at a suitable controlled boundary.

## 3. Runtime behavior

- Start migrations once as a controlled release step, never concurrently in every API replica.
- Build immutable OCI images in CI, promote the same digests to staging and production.
- Run application processes as non-root where supported, drop unnecessary capabilities, use no-new-privileges, bound resources and test read-only filesystem compatibility before enforcement. Provide explicit writable temporary paths.
- Use graceful termination, bounded request timeouts and clear startup/readiness/liveness semantics. Liveness should not fail just because an external provider is temporarily unavailable; readiness should reflect ability to serve core traffic.
- Trust forwarded headers only from known proxy infrastructure. Require HTTPS, secure cookies and validated CORS/origin behavior.
- Separate runtime and migration database roles when schema and permissions allow it. Runtime credentials must not be administrative.

## 4. Data and dependency design

Postgres is the authoritative store. Index frequent access paths based on query plans; scope vector searches and ordinary reads to the authenticated data owner. Use controlled connection pools and timeouts sized across all replicas, not per container in isolation. Avoid logging raw query parameters or uploaded content.

Redis must be reachable and authenticated; rate limiting must be atomic and shared across API workers. In production, a rate-limit backend outage must not silently permit unlimited protected requests. Select fail-closed or a tightly bounded degraded mode for each route and test it. Cache keys need environment and ownership namespaces, TTLs, and versioning where relevant.

Provider abstraction should expose typed errors, deadlines, cancellation, bounded retries with jitter and explicit fallback policy. Retry safe requests only; do not multiply cost or repeat non-idempotent writes. Record usage metadata without raw prompts or answers by default. Apply per-user and global budgets. Do not make provider credentials available to execution sandboxes.

User-submitted code is hostile. A general-purpose code runner in the same trust domain as the API is not an acceptable isolation guarantee. Disable execution in production until the threat model's execution-specific gate passes. Use short-lived sandboxes with no credentials, restricted egress, isolated filesystems and CPU/memory/time/output limits.

## 5. Availability and evolution

Phase A: single deployment region, managed database/cache preferred, immutable images, monitored backups, restore and rollback. A single VM is a single failure domain and is not sufficient evidence of a 99.9% availability objective.

Phase B: after staging evidence, distribute replicas across failure domains, add managed HA persistence, private networking and tested traffic failover. Externalized session/rate-limit state is a prerequisite.

Phase C: add durable queues for workloads that need asynchronous retries or long processing, when request duration or concurrency demonstrates need. Design job states, idempotency, bounded retries, dead-letter handling and cancellation before introducing workers.

Scale from evidence: review saturation when CPU, memory, connection usage or error budget consumption reaches sustained operational thresholds. Establish workload, baseline and bottleneck before changing instance sizes or topology. Use database EXPLAIN and measured vector recall/latency to select indexes. Do not introduce sharding prematurely.

## 6. Environment separation

Use distinct local, CI, staging and production data and credentials. CI uses synthetic fixtures and mocked providers. Staging must not share the production database, Redis namespace or secret values. Use an approved secrets store and scoped, rotated workload credentials. No real candidate content should be copied to non-production without a reviewed treatment and authorization.

## 7. References

- [Docker Compose networking](https://docs.docker.com/compose/how-tos/networking/)
- [Docker port publishing](https://docs.docker.com/engine/network/port-publishing/)
- [Compose startup order](https://docs.docker.com/compose/how-tos/startup-order/)
- [PostgreSQL backup and restore](https://www.postgresql.org/docs/current/backup.html)
- [OpenTelemetry documentation](https://opentelemetry.io/docs/)
