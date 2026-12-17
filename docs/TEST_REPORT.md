# Test execution record

## Frontend revision · 17 December 2026

**33 automated cases passed.** [Interface review and captures](UI_REVIEW.md) · [How to rerun](TESTING.md)

| Check | Observed result |
|---|---|
| ESLint, Prettier and strict TypeScript | Passed. Formatting checked across the web source and browser tests. |
| npm run build | Server TypeScript compilation and Vite production build passed. |
| npm test | 10 unit and DOM tests passed in 2.56 s. 11 integration tests passed in 7.76 s with native PostgreSQL 17. |
| npm run test:e2e | 12 Chromium scenarios passed in 1.1 minutes. Includes the nine audited scenarios and three new interface scenarios. |
| Compiled frontend | A local Caddy instance served the Vite output over HTTPS, proxied the compiled API in test mode and handled WSS. The local browser accepted the development certificate. Two accounts opened a shared document and rendered a remote caret. |
| Screen checks | 14 real captures, 10 desktop and four phone layouts. No document-level horizontal overflow at the capture widths. The mobile test also measured layout at 320, 390, 768, 1024 and 1440 CSS pixels. |
| Automated accessibility inspection | axe-core 4.14.1 reported zero violations across the 14 captured states on the final pass. This is a bounded check, not an accessibility certification. |

The full browser suite ran in Playwright with Chromium 158.0.8127.0. The three additional scenarios tested keyboard search and menus, focus restoration after cancellation, collaborative message edits and deletions, highlight isolation during export, registration validation, the mobile navigation drawer, toolbar paging and dark mode. Existing scenarios now exercise in-app link and confirmation dialogs, read-only version labeling and checklist geometry. Earlier failures and fixes are described in the [interface review](UI_REVIEW.md). The last run logged transient Vite socket errors during deliberate disconnects and process restarts. The recovery assertions passed.

Phones were represented by browser viewports, including a touch-enabled context. No physical mobile device, Windows installation, Firefox, Safari, full screen-reader evaluation, public deployment or hosted CI run was part of this frontend review. The earlier infrastructure audit below is retained as a separate historical record.

## Previous deployment audit

**16 December 2026 · 30 automated cases passed.** See [the audit report](AUDIT.md) for severity, code changes, verification boundaries and operational requirements. The original delivery’s 15-test record is superseded by this audit run.

## Environment and commands

Linux, Node.js 24.24.0, npm 11.21.3, PostgreSQL and psql 17.12, Prisma 6.19.3, Vitest 4.1.12, Playwright 1.66.0, standalone Chromium 158.0.8127.0, Docker Compose CLI 2.40.3 and Caddy 2.11.9. Tests exercised native PostgreSQL on the loopback interface with temporary synthetic accounts. Playwright used the executable override documented in [TESTING.md](TESTING.md).

| Executed | Result |
|---|---|
| Original baseline | 8 unit and DOM, 3 API and 4 browser cases passed. Baseline lint, type check and production compilation passed. |
| npm ci and npm run setup | Clean installation completed. A separate clean-copy run also used the restricted database owner. |
| npm run db:generate, db:migrate, db:seed | Generated Prisma client, applied initial and incremental migrations, reran migrations with none pending, and seeded twice. |
| Prisma validation | Schema validated. Readiness returned 503 on an initial-schema fixture and 200 after the journal migration. |
| npm run format, lint and typecheck | Formatted source. ESLint and strict TypeScript passed including the new tests and scripts. |
| npm test | 10 unit and DOM cases in three files, 2.59 s. 11 Supertest and database integration cases in two files, 9.39 s. |
| npm run test:e2e | 9 browser scenarios passed in 56.1 s. One worker started and stopped the actual service. |
| npm run build | Both the server TypeScript build and production Vite bundle succeeded. |
| npm run api:spec | Repeated generation matched the contract byte-for-byte. Swagger Parser validated OpenAPI 3.1 with 42 operations and 32 paths. |
| npm audit | No known package advisories reported. This check is time-dependent. |
| Pruned runtime | npm prune --omit=dev --ignore-scripts retained the dependencies required for the server, Prisma and the production-mode smoke test. |
| Infrastructure checks | Compose configuration parsed and Caddy validation passed. The PostgreSQL bootstrap script ran locally using psql. The role had no SUPERUSER, CREATEDB or CREATEROLE flags. The production role check rejected an administrative login. |

## Browser evidence from the final suite

| Scenario | Time | Result |
|---|---:|---|
| Parallel authors, carets, same and distinct paragraphs, offline merge, anchored discussion, version preview, stale-client restore, refresh, controlled restart and fresh login | 14.8 s | Passed |
| Private access, direct viewer client write denial, persisted content, online demotion and removal during an offline edit | 5.9 s | Passed |
| Phone viewport, theme, bold, undo/redo, three downloaded formats, Chromium PDF and account switch | 3.8 s | Passed |
| Inline styling, links, headings, alignment, lists, quote, code, divider, table actions, focus mode, diagnostics and dashboard lifecycle | 4.8 s | Passed |
| Cancelled pending invitation rejected in recipient context | 3.4 s | Passed |
| Offline tab closed, remote addition, online reopen and convergence | 5.8 s | Passed |
| Forced Node stop after synchronization. One pending journal row, fresh browser recovery and compaction | 4.8 s | Passed |
| Repeated room departure, reconnect and presence cleanup | 6.3 s | Passed |
| Blocked IndexedDB access, online editing and refresh | 3.6 s | Passed |

Timings are recorded test durations including setup and waits. They are not performance benchmarks. The original suite and the updated suite also ran from separate checkout copies. The final readiness change received a further full-suite run.

## Debugging and limitations

Earlier audit iterations caught two test fixture errors. A test looked up a mixed-case email after server normalization and a new offline test referred to an undefined browser context. Both tests were corrected, then recompiled and rerun. The latter now uses two pages in one explicitly owned browser context so closing the active tab preserves its browser storage.

Vite logged transient socket resets or broken pipes during disconnect, reload and shutdown tests, plus connection refusal during deliberate process termination. The clients subsequently converged or recovered. No failed assertion was hidden. The testing environment also emitted npm proxy-configuration and terminal color warnings.

The production-mode smoke test used a local TLS certificate and a test browser accepting that certificate. The Caddy upstream hosts and filesystem root were substituted for local execution. A new account created and edited a document over WSS, both cookies were Secure, HttpOnly and SameSite Strict, the readiness endpoint returned 200, the internal static probe returned 200, development documentation returned 404 and graceful server shutdown returned exit code 0.

Docker Engine was unavailable. No image build, container start, public certificate, live hosted CI or external deployment was verified. No Safari, Firefox, physical-device, Windows, full screen-reader, capacity, prolonged memory, database power-failure or independent penetration test was performed. Chromium printed PDF bytes through automation. Native operating system print dialogs were not automated.
