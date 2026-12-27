# ADR 0003: Isolate production networks and public ingress

- Status: Proposed
- Context: Improvement 003
- Supersedes: None

## Context

The inspected deployment baseline published API and web ports and used a shared default Compose network. Production configuration validation is necessary but does not prevent accidental exposure. AI clients and storage may require outbound connectivity, so a blanket internal network would break legitimate requests. The developer uses Windows without Docker.

## Decision

Use a TLS proxy as the only public entry point. For the initial VM topology, bind web and API published ports to host loopback; never publish Postgres or Redis. Route public requests through the proxy. Keep DB traffic on a separate internal network joined only by database, API and migrations. Maintain an egress-capable application network for approved outbound connections. The proxy is on the host in this reference; a containerized proxy would instead share an ingress network with un-published backend services.

Redis should normally be a managed private authenticated service. If used in Compose, use a private network and no host publication. Deny unauthorized access independently at the service and host/cloud firewall layers. Keep execution outside the application trust domain.

## Alternatives considered

1. Public web/API ports: simpler but bypasses TLS and ingress controls.
2. One Compose network: simple but lacks meaningful service-level separation.
3. Fully internal network: protects egress by blocking legitimate external provider calls.
4. Managed ingress/private services: supported alternative for a managed deployment; higher external platform dependency.

## Consequences

- Must configure TLS, route prefixes, trusted proxy headers and browser API URLs before release.
- API retains controlled outbound connectivity; web cannot reach DB network.
- The developer can test native code; container topology tests run on a hosted Linux runner.
- A loopback binding alone does not enforce authorization or protect against a compromised host.
- Preserve existing database volume identities when updating Compose. Never reset volumes as part of deployment.

## Acceptance

- Compose configuration and GitHub-hosted startup tests verify topology.
- External probes cannot reach application service ports or persistence endpoints.
- Web → API and API → DB/cache work; web → DB is denied.
- Approved outbound dependencies remain usable.
- TLS, origin handling, forwarded headers, ingress readiness and streaming are verified in staging.
- Evidence and actual deployment topology are linked in the release record.

This ADR remains Proposed until implementation, evidence review and an explicit acceptance commit.
