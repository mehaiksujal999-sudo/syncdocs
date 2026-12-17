# SyncDocs deployment audit

**16 December 2026 · Release decision — hold public production rollout**

The corrected source is suitable for a local demo and a controlled, single-backend staging trial. The audit found issues in persistence, permissions and deployment configuration that the original passing suite did not cover. Changes are applied in the repository. A public production release still needs a container run, restore rehearsal, capacity measurements, and identity and data-retention decisions.

## Evidence at a glance

| Check | Original | Updated |
|---|---|---|
| Unit and React DOM | 8 passed | 10 passed |
| Supertest with PostgreSQL | 3 passed | 11 passed |
| Playwright with Chromium | 4 passed | 9 passed |
| Automated total | **15 passed** | **30 passed** |
| ESLint, strict TypeScript, production builds | Passed | Passed, including a clean installation |
| Dependency audit | 0 known findings | 0 known findings at check time |
| OpenAPI | 40 operations on 31 paths | 42 operations on 32 paths, independently parsed and regenerated |
| Schema | Initial migration applied | Original schema upgraded and both migrations applied from empty databases |
| Production-mode verification | Prior delivery evidence excluded from this verdict | Local HTTPS, WSS, cookies, document creation and editing passed with a pruned runtime |
| Docker and external CI | No daemon | Compose and Caddy validated. Container execution and GitHub Actions remain unverified |

**Strongest recovery evidence.** A Playwright test terminated the Node child process without a shutdown flush. One update was in PostgreSQL’s journal when it stopped. After restart, an independent browser signed in, recovered the expected text and confirmed that the pending row was compacted. A separate test closed an offline tab, wrote more text online and reopened the disconnected account in its original browser context. Both clients converged. These scenarios do not prove zero data loss.

## Scope and evidence standard

The original SyncDocs.zip had SHA-256 `8a8a6d06743e96f5110b7d55aead9fb65654d2942c1e385300a6639d0465ccba`. Its 89 source and documentation files matched the workspace before changes. The audit covered build configuration, npm workspaces, client routes and forms, editor lifecycle, REST contracts, login and session management, roles, socket handlers, Yjs state, IndexedDB, discussions, recovery, database schema and migrations, exports, Docker, Caddy, CI, tests and user-facing technical guides. Tests ran on local synthetic data. No external target was tested or changed.

Severity reflects likely consequence in this application. **High** covers loss of accepted work, account or authorization errors and excessive database privilege. **Medium** covers integrity, resilience, privacy or operational failures with narrower reach. **Low** covers usability and documentation. Findings include code-review risks and observed behavior. A passing regression verifies its stated case. It does not imply that every pre-fix issue was reproduced as an incident.

Paths in the tables use **API** for `apps/api/src`, **Hub** for `apps/collaboration/src`, **Web** for `apps/web/src` and **DB** for `packages/database`. Each row gives both the check made and its unverified boundary.

## High-severity findings

| ID and issue | Affected files | Applied fix | Verification | Remaining limitation |
|---|---|---|---|---|
| H1 · Protocol acceptance could precede the first database write | Hub/server.ts, Hub/persistence.ts, DB/prisma/schema.prisma and second migration | Journal validated, authorized deltas in PostgreSQL before normal Hocuspocus application and acknowledgement. Compact base and rows in one transaction. Replay on load. | Forced Node termination with one pending row, fresh login, recovered content and drained journal. Duplicate replay checked. | No guarantee for edits that never reached PostgreSQL, a lost database volume or failed backups. |
| H2 · Separate permission checks and writes could observe different roles | DB/src/index.ts, API/documents.ts, comments.ts, sharing.ts, history.ts, Hub/persistence.ts | Lock the document, re-read its permissions and mutate within the same transaction. Journal admission also checks current session, grant, role and generation. | Concurrent role-change and queued-write test passed. Live downgrade and offline removal passed. | A hot document serializes writes. Multi-worker grant invalidation remains absent. |
| H3 · A stale owner action could restore over a newer generation | API/history.ts, Web/editor/Panels.tsx, Hub/persistence.ts | Require expectedGeneration, recheck it under lock, fold pending changes, capture the pre-restore state, replace content and atomically advance the generation. | Stale repeated restore returned 409. Stale offline content stayed out after restore. The before-restore version was listed. | Old-generation unsent work stays isolated. There is no user-facing import tool for it. |
| H4 · Logout could leave a session active without its refresh cookie | API/auth.ts and session.ts | Revoke rows matching a verified access session or current refresh digest. Close matching sockets and clear both cookies. | Access-cookie-only logout followed by a protected request returned 401. Existing rotation tests passed. | If both credentials are absent or unverifiable, the server cannot identify a session to revoke from that browser. |
| H5 · A pending login could outlive a password change | API/auth.ts and session.ts | Lock the user and recheck the verified password hash before inserting a session. Apply bcrypt byte checks to current-password verification. | A stale credential proof failed to create a session after a password change. Prior sessions were revoked. | No password recovery, email verification or MFA workflow. |
| H6 · The original container used the PostgreSQL bootstrap superuser as the application login | docker-compose.yml, docker/init-app.sh, scripts/check-db-role.mjs, setup scripts, .env.example | Separate bootstrap and application secrets. Create an ordinary database owner for new volumes. Refuse privileged production startup through the Compose entry command. | Ran initialization with PostgreSQL 17 and psql. Checked three privilege flags, rejected the test superuser, migrated and served using the restricted owner. | Existing volumes do not rerun initialization. Native operators must check their roles. Separate runtime DML and migration DDL roles are still recommended. |

## Medium-severity findings

| ID and issue | Affected files | Applied fix | Verification | Remaining limitation |
|---|---|---|---|---|
| M1 · Pending links were difficult to revoke and could race replacement or survive trash | API/sharing.ts, documents.ts, Web/editor/Panels.tsx | Serialize issuance and acceptance, expose token-free pending metadata, add owner cancellation and invalidate pending links on trash. | Concurrent issuance left one link. Recipient cancellation was denied. Cancelled and trashed links failed redemption. Browser cancellation passed. | Email control is unverified. Do not assume that an account name proves ownership of an address. |
| M2 · An old tab could retry a request after the account changed | Web/api.ts, main.tsx, pages.tsx, API/endpoint.ts | Add expected-account checks and a mismatch reload. Coordinate refresh with Web Locks where supported and check the current session before consuming another refresh cookie. | Mismatched account header rejected before document creation. Account-switch isolation and token rotation passed. | No formal cross-tab scheduling proof. Browsers without Web Locks fall back to single-tab coordination. |
| M3 · Presence removal was not limited to the sender’s awareness ID | Hub/server.ts | Bind the awareness client to the connection, filter unrelated removals and cursor fields, and derive identity from the account. | Unit test checked foreign removal filtering, malformed cursor fallback and identity replacement. Live remote caret and presence passed. | Display names and colors can coincide. Presence is ephemeral. |
| M4 · Full metadata lookups on cursor traffic imposed repeated database costs | Hub/server.ts, persistence.ts | Check new writes transactionally. Use immediate peer eviction and a five-second recheck interval on incoming non-write traffic. | Viewer write denial through a direct provider, legitimate simultaneous editing and role changes passed. Code inspection confirms removal of unconditional per-frame metadata lookup. | No throughput benchmark. Out-of-band SQL administration bypasses application eviction. |
| M5 · Timestamp-only checkpoint eligibility and overlapping workers risked redundant history | Hub/persistence.ts, server.ts, DB/prisma | Added an indexed dirty flag and conditional locked claim. Prevent overlapping maintenance runs. Compact orphaned journals even without a room reopen. | Concurrent checkpoint calls produced a single version. A later clean pass created none. | Maintenance processes bounded batches. Retention limits and backlog monitoring remain necessary. |
| M6 · Shutdown could race queued messages and rewrite clean state | Hub/server.ts, persistence.ts | Stop admission, await queued frame work and maintenance, then compact pending rows. Generation guards protect replacements. | Graceful shutdown exited successfully. Controlled and forced restart tests recovered content. | The shutdown deadline is finite. Database failure during the deadline was not fault-injected. |
| M7 · Comments accepted syntactically valid but unusable selection anchors | API/comments.ts, Web/editor/Comments.tsx | Resolve endpoints against the document’s current generation, check attachment and collapsed same-node ranges, refresh navigation targets and wait for sync when posting. | Invalid range and stale generation returned 409. Selection still navigated after insertion. Reply, moderation and resolution passed. | The quote remains a user-supplied excerpt. Complete semantic validation of arbitrary cross-node replacements is outside these tests. |
| M8 · Replaying the entire local cache at every pause was expensive | Web/editor/cache.ts, live.ts | Advance an incremental verifier over unseen IndexedDB keys, discard obsolete callbacks, cancel timers and release the verifier on unmount. | Offline close/reopen and concurrent merging passed. Storage denial fallback passed. | A validation replica still consumes memory. Browser quota exhaustion, eviction and storage corruption require additional testing. |
| M9 · Connection recovery and room teardown could display stale state | Web/editor/live.ts, Workspace.tsx, Panels.tsx, Comments.tsx | Reset network status, stop stale retries, update status after authentication, dispose listeners and scope or expire private queries across generation and grant changes. | Repeated room departure and re-entry returned presence to one and then two. No duplicated test edits. | No long-duration heap profile. A cold load requires a network and valid session. |
| M10 · Test runners could write to the application schema | scripts/test-db.ts, vitest.config.ts, playwright.config.ts, package.json | Reserve a local syncdocs_test schema, validate connection options and deploy migrations before integration and browser runs. | Verified current_schema(), separate public and test tables, host guards and clean setup under an ordinary owner. | Use a disposable database. Do not point a local tunnel at production or run parallel suites sharing this schema. |
| M11 · A healthy user table could mask a missing collaboration migration | API/app.ts, Caddyfile, docker-compose.yml | Readiness probes now reference the state and journal schema. Isolate probe rate limits. Check a served static asset rather than the Caddy administration endpoint. | Original schema returned 503. After applying the second migration it returned 200. The local Caddy static check returned 200. | Readiness is a lightweight probe. It does not establish storage capacity or end-to-end convergence. |
| M12 · Runtime image inherited the build toolchain and CI only parsed Compose | Dockerfile, .dockerignore, .github/workflows/ci.yml | Added a pruned runtime stage, narrower copies, excluded secret and dump patterns, and added CI container startup, readiness and seed steps. | Clean dependency install, production prune, local server startup, HTTPS/WSS and Compose parsing passed. | Docker Engine and hosted Actions unavailable. Actual image build, volume initialization and container DNS still need verification. |

## Lower-severity findings

| ID and issue | Affected files | Applied fix | Verification | Remaining limitation |
|---|---|---|---|---|
| L1 · Editor navigation and repeated UI work | Web/editor/Workspace.tsx, live.ts, Web/dashboard.tsx, ui.tsx | Open permitted hyperlinks in viewer mode or with Ctrl/Command-click, close menus on outside interaction, keep Escape from closing underlying panels during dialogs, correct empty pages and throttle counter updates. Avoid rerenders for unchanged peer lists. | Lint, types, build, formatting, profile, counter, presence, theme and dashboard scenarios passed. | External link opening, all keyboard paths and screen readers were not individually verified. |
| L2 · Test coverage missed crash recovery and cross-account behavior | tests/unit/guards.test.ts, tests/integration/*.test.ts, tests/e2e/session.spec.ts | Added 15 regression cases and strengthened existing cases. Track uncaught page errors on account pages. | Baseline 15 and revised 30 tests passed. | Chromium and synthetic accounts only. No operating system print-dialog test or exhaustive error-path coverage. |
| L3 · Installation, API and study materials described old behavior | README.md, docs/*.md, docs/openapi.json, PROJECT_STATUS.md | Updated storage diagrams, restore body, pending links, role and upgrade instructions, test isolation, learning snippets and interview explanations. | Regenerated identical contract and independently parsed OpenAPI 3.1. Local Markdown paths checked at packaging. | PowerShell and deployment instructions still require real Windows and hosting checks. |

## Reproduce the audit

1. Use a local development configuration and a disposable PostgreSQL database. For a fresh project run `npm run setup` once, then configure the database as described in docs/INSTALL.md. Keep credentials out of Git. For existing files follow the upgrade section below.
2. Run `npm ci`, `npm run db:generate`, `npm run db:migrate` and `npm run db:seed`. Seed only a local demo database.
3. Run `npm run lint`, `npm run typecheck`, `npm test`, `npx playwright install chromium`, `npm run test:e2e` and `npm run build`. The browser tests launch and stop their own local Node server. Use ports 5174, 4011 and 1235 exclusively for the suite.
4. Run `npm run api:spec` and compare docs/openapi.json. Run `npm audit`, `npx prisma validate --schema packages/database/prisma/schema.prisma` and `docker compose config --quiet`. Use `caddy validate --config Caddyfile` with a Caddy installation.
5. On a Docker host use `docker compose up --build -d --wait`, `docker compose ps`, `docker compose exec backend npm run db:seed` and verify the two-profile demo in docs/DEMO.md. These container steps remain a release gate.

## Upgrade without losing work

The complete ZIP and patch are alternative delivery formats. The patch targets the exact original archive. Copy it beside the original project, open the project root and use `git apply --check ../SyncDocs_Audit.patch` before `git apply ../SyncDocs_Audit.patch`. If the check fails, preserve local edits and review differences against the complete ZIP. Do not overwrite an existing private .env or database.

1. Stop the old backend after syncing clients. Take a backup and test recovery in staging. Keep the same Compose project name and disk volume when upgrading.
2. With an existing .env run `npm run setup:upgrade` for Compose. The command adds a bootstrap secret without changing existing credentials. Existing superuser-based production volumes need a separate ordinary database owner before deployment. Follow docs/DEPLOYMENT.md.
3. Run the two committed migrations using the provided migration command for native mode or the backend entry command on Compose. Deploy both frontend and backend at once. Clients must supply `expectedGeneration` when restoring a version. Reload open browser tabs.
4. Verify the production origin, proxies and HTTPS. Check the database role and a complete recovery workflow. Do not roll back to an older binary while journal entries are pending.

## Remaining release gates

- **Deployment.** Run the revised Docker and GitHub Actions paths on a clean host. Rehearse a volume upgrade and restore from backup. Test public TLS, cookie behavior, proxy forwarding and WebSocket timeouts. No repository or service was published.
- **Identity and privacy.** Add verified email ownership and recovery for open registration. Cached documents and exports already delivered to a device cannot be remotely erased. Define a retention policy for versions, obsolete caches, sessions, invitations and activity.
- **Load and resource control.** Keep one backend replica. Measure lock waits, queue depth, memory, compaction time and reconnect storms under representative traffic. The 2 MiB frame limit may block large offline changes. Application-level content quotas and stronger hostile-input isolation need separate validation.
- **Reliability.** The journal adds a transaction and validation work. Uncommitted or unsent changes still depend on browser recovery. No automatic merge is permitted from a superseded generation. Add manual recovery of stranded drafts before promising that workflow.
- **Testing.** Exercise Firefox, Safari, Windows, real phones, screen readers, constrained storage, database outages and extended sessions. No third-party penetration test, production load certification or uptime guarantee is implied.

## Technical references

Review criteria were cross-checked against [PostgreSQL row locks](https://www.postgresql.org/docs/17/explicit-locking.html), [Hocuspocus hooks](https://tiptap.dev/docs/hocuspocus/server/hooks), [Yjs update semantics](https://docs.yjs.dev/api/document-updates), [OWASP session management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) and [OWASP WebSocket security](https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html). Repository findings and test outcomes above are from local inspection and execution.
