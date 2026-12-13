# Security model and limitations

## Intended boundary

Run this application on one trusted computer with loopback-only services. A random local bearer session separates browser workspaces. Anyone who controls the computer or obtains the browser token may be able to read its contents. The local service has no SSO, password recovery, role administration, token expiration or encrypted storage layer. It is unsuitable for untrusted multi-user deployment without additional controls.

| Risk | Implemented behavior | Residual risk |
| --- | --- | --- |
| Cross-session reads | Resolve a session digest, validate base ownership and scope IDs to the base. Tests cover foreign sessions and threads. | Local browser storage can be stolen by a compromised origin or machine. |
| File abuse | File count and size caps, path restrictions, format checks, Office archive expansion bounds, macro checks and text limits. | Complex parsers run locally. Add sandboxed workers, malware scanning and per-user quotas before accepting arbitrary uploads. |
| Indirect instructions | Strip active HTML, detect some suspicious input, quote evidence and isolate explicit tool routing. The chat view disables remote Markdown images and active links. | Heuristics can miss obfuscation. Treat even a checked answer as untrusted. |
| Web requests | HTTP(S) only, public resolved addresses, pinned connection, TLS hostname verification, no redirects, restricted content types, size and timeout caps. | Public hosts can track requests. Add a controlled egress proxy and domain allowlist for organizational deployments. |
| Database modification | Fixed SQL grammar, inspected identifiers, approved base tables, 50-row cap and query deadlines. SQLite uses read-only URI, query-only mode and an authorizer. PostgreSQL uses a read-only transaction and statement timeout. | The database operator must provide a read-only role. Configured reporting access is shared between local sessions. |
| Code execution | Restricted arithmetic AST with numeric bounds. No Python eval or shell command supplied by the user. OCR uses fixed executable names and argument lists. | Protect the executable search path and keep parsers and OCR tools patched. |
| Resource exhaustion | Bounded work queue, serialized inference, iteration caps, upload limits, rate limiting and model HTTP timeouts. | A trusted user can still consume disk or memory through many large bases. The rate limiter is process-local. |
| Leakage | No keys in source, local state excluded from Git, optional tracing disabled by default. | Logs, snapshots and database backups may retain content. Local SQLite files are unencrypted. |

## Retention

Removing a document deletes its current text chunks and vectors. Previous chats, report snapshots, checkpoints and activity records may still refer to it. Deleting an entire base also clears its associated checkpoints and SQLite child records. File deletion is not a secure erasure guarantee. Protect backups and purge historical copies according to the applicable retention policy.

## Before network deployment

Add identity-provider authentication, document-level access control, tenant-aware tool credentials, TLS termination, external rate limiting, audit controls, encrypted backup testing, stronger output checks and isolated parsing. Replace the in-process queue with durable jobs and a recovery protocol. Review dependency licenses, model terms, privacy requirements and incident response procedures. Validate controls with an independent security review before handling confidential organizational content.

## Reporting issues

Send a minimal, synthetic reproduction privately to the maintainer. Omit live tokens, proprietary documents, local database files and raw prompts containing confidential material.
