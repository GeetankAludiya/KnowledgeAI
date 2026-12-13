# Engineering notes

## Initial local build

The starting workspace contained an existing Python 3.12 environment, environment configuration and mostly empty source packages. The implementation retained the local environment and moved runtime dependencies into a smaller lockfile. Development installation uses inexact synchronization to preserve unrelated installed tools. A separate clean environment verified that the application did not depend on the original notebook stack.

## Evidence checks

An early compound question confused a recovery location with headquarters. Agentic retrieval now retains a leading result for each lexical subquestion, and verification checks claims against their own cited sources. An ambiguous pronoun without conversation history now triggers abstention. The later smoke run also removed a redundant citation when one source supported the full compound claim.

## Operational fixes

- A conversation insert used incorrect SQLite parameter binding. An integration test now covers save, reload, follow-up and deletion.
- Separate thread-owned activity records prevent identical questions in distinct conversations from being deleted together.
- Selecting a reachable IPv4 address after validating the entire DNS result set and using a current CA bundle restored public HTTPS import on the target network.
- Windows tests identified time spent waiting for localhost IPv6 fallback. The local HTTP endpoint is normalized to IPv4.
- The live browser pass uses an isolated Playwright Chromium profile. The production bundle loads Markdown and syntax highlighting with the chat view.

For the current measurements, see [evaluation.md](evaluation.md). Earlier reports are labeled there to avoid comparing timings collected under different cache conditions.
