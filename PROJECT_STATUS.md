# SyncDocs project status

**17 December 2026 · Staging candidate. Public release on hold.**

| Scope | Status | Evidence |
|---|---|---|
| Source inventory and build | Verified | 89 original files matched the input archive. Clean installation, lint, strict TypeScript and server and web production builds passed. |
| API and database | Verified | 42 documented operations on 32 paths. PostgreSQL creation and upgrade exercised. Schema and generated contract validated. |
| Authentication, session rotation and logout | Tested | API and browser checks include password change, partial-cookie logout, old credential check and stale tab rejection. |
| Document lifecycle and sharing | Tested | Creation, authorization, star, rename, copy, trash, restore, deletion, invitation cancellation and live role changes. |
| Rich text, threads, history, diagnostics and exports | Tested | Browser controls and downloads, selection navigation, thread lifecycle, version preview and restoration, counters and diagnostics. |
| Concurrent and disconnected editing | Verified | Two independent accounts converged after same-paragraph edits and offline work. An unsent local draft was recovered on online reopen. |
| Journal, compaction and generation fencing | Verified | A forced Node restart left a pending journal entry. A fresh client recovered content and the row was compacted. The stale generation test passed. |
| Browser lifecycle | Tested | Repeated room exits and entries corrected presence counts. Storage-unavailable fallback worked. Long-run heap behavior remains unmeasured. |
| Frontend revision | Tested | [14 desktop and mobile screenshots](docs/UI_REVIEW.md), keyboard focus checks, touch viewport, accessible names and live collaboration. |
| Automated suite | Verified | 10 unit/UI, 11 integration and 12 end-to-end tests passed. |
| Deployment components | Tested | Restricted database role, pruned runtime, local HTTPS/WSS, role checks, static probe, health and readiness. |
| Actual Compose execution | Blocked | No Docker daemon in the workspace. The revised workflow includes Docker startup and health checks on a capable runner. |
| Documentation and GitHub workflow | Implemented | Updated audit, learning, interview, API, security, installation and deployment materials. Hosted CI was not run. |
| Production rollout | Not started | No external deployment, repository publication or account creation. |

The status labels apply only to the evidence listed. See [AUDIT.md](docs/AUDIT.md) for all findings, [TEST_REPORT.md](docs/TEST_REPORT.md) for execution details and [DEPLOYMENT.md](docs/DEPLOYMENT.md) for upgrade requirements.
