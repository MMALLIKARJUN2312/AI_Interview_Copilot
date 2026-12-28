# Security and threat model

**Status:** Proposed; implementation and independent review required. Revisit after every new trust boundary.

## Assets and boundaries

Treat identity/session tokens, resume text, interview transcripts, code submissions, embeddings, model outputs, secrets, object storage and backups as sensitive. Actual enabled features determine the data inventory. Browser input, uploaded documents, provider responses and user code are untrusted. Separate user identities, the application, persistence, provider APIs, CI/CD and code execution.

| Threat | Required control | Verification |
|---|---|---|
| Broken object authorization / cross-user RAG | Server-side ownership checks for every object and vector query; never trust caller-supplied user identity | Two-user access matrix including guessed identifiers, list and search |
| Token theft/session fixation/CSRF | Secure cookie and token lifecycle, session invalidation, anti-CSRF controls for relevant cookie-authenticated mutations, allowed origins | Logout/replay/origin tests |
| SQL injection / XSS | Parameterized queries; schema validation; escaped rendering; safe Markdown/link handling | Malicious input tests, static checks |
| Upload/parser abuse | Enforced size and content limits, isolated parsing, private storage, restricted URLs, safe filenames | Malformed, oversized, disguised and traversal cases |
| SSRF | Strict URL and destination allowlists where remote fetch is needed; deny private/metadata addresses and unsafe redirects; controlled outbound network | Redirect, DNS and internal-IP cases |
| Secret exposure | Secret store, scoped keys, rotation, redaction, no secrets in client bundles or CI output | Secret scan, bundle/log review and rotation drill |
| Supply-chain compromise | Locked dependencies, signed/provenanced images where supported, approved Actions and least-privilege tokens | CI audit, image scan and artifact verification |
| Resource exhaustion and cost abuse | Request/upload caps, shared rate limiting, concurrency limits, deadlines and budget checks | Concurrent abusive traffic and cache outage tests |
| Prompt injection and leakage | Treat retrieved documents as data, not instructions; server-side policy; never expose secrets or arbitrary tools to the model | Adversarial document/prompt evaluation |
| Unsafe model output | Structured validation and safe rendering; human review for consequential claims; no model-driven authorization | Invalid schema, hallucination and unsafe-link tests |
| Untrusted code execution | Separate sandbox, no ambient credentials/host access, restricted network and hard resource ceilings | Isolation review and authorized adversarial testing |
| Insider or operational misuse | Least privilege, separate environments, administrative audit and reviewed access | Access review and audit-event tests |
| Data persistence after deletion | Defined data lifecycle, provider retention review, backup expiry and restore-time deletion reconciliation | End-to-end deletion exercise |

## Code execution launch gate

Treat all snippets as hostile. Do not rely on language restrictions, process timeouts or ordinary application containers alone. Require a reviewed execution isolation boundary (dedicated service/hosts or suitable sandbox), non-root identities, no host mounts or Docker socket, no privileged access, no application credentials, network denial by default, per-job disposable filesystems and hard resource/output limits. Verify isolation against the surrounding environment, not just functional compilation. If the service is externally hosted, document its trust model, private/authenticated access and operational guarantees. Keep execution disabled until the controls are evidenced.

## AI and privacy policy

- Limit collection to what the user needs; inventory subprocessors, data locations, purpose, retention, deletion and export paths before public release.
- Explain AI-generated practice feedback and limitations. Resume or interview scoring must not claim to be a verified employer ATS result or be presented as a hiring decision. Do not infer protected attributes for scoring.
- Use synthetic/de-identified evaluation records. Avoid sending unnecessary personal identifiers to external models, and review vendor data-use/retention terms before deployment.
- Bind all retrieval to authenticated ownership and reject unauthorized access before building prompts. Treat embedded instructions as untrusted.
- Never log raw resumes, transcripts, source code, tokens, prompts or outputs by default. Prefer request IDs, bounded metadata, usage, error category and timing. Restrict and expire any explicitly approved diagnostic data.
- Provide retention and deletion policies covering Postgres, vector indexes, objects, caches, logs, backups and provider data where supported. Establish a documented deletion reconciliation process for restored backups.
- Determine applicable law and contracts with qualified review. Do not claim GDPR, SOC 2, ISO 27001 or other compliance merely because controls are documented.

## Vulnerability and incident handling

Record severity, owner, due date, affected version, exploitability, mitigation and verification. Block exploitable critical/high findings at release unless genuinely false-positive or not applicable with documented security approval; do not accept unresolved launch-blocking risks. Rotate exposed secrets promptly; revoking a secret matters even if deleted from Git history. Keep sensitive incident evidence access-controlled.

## References

- [OWASP ASVS](https://owasp.org/www-project-application-security-verification-standard/)
- [OWASP API Security](https://owasp.org/www-project-api-security/)
- [OWASP GenAI Security Project](https://genai.owasp.org/)
