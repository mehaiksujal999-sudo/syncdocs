# Test guide

Use a disposable local database. The npm integration and end-to-end commands run committed migrations in a reserved `syncdocs_test` PostgreSQL schema before starting. They use TEST_DATABASE_URL if set, otherwise DATABASE_URL. Configuration rejects nonlocal hostnames and arbitrary connection parameters. The role must be able to create the schema. Never direct tests to a live database, even through a local proxy. Avoid simultaneous runs against the same test schema.

## Native installation

From the root after setup, database creation, `npm ci` and migrations, run these in PowerShell.

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run test:unit
npm.cmd run test:integration
npm.cmd test
npx.cmd playwright install chromium
npm.cmd run test:e2e
npm.cmd run build
npm.cmd run api:spec
npm.cmd audit
```

`npm test` repeats the two Vitest suites. It excludes Playwright. The browser tests start their own Vite and Node processes on 5174, 4011 and 1235. Keep those ports free. They stop and restart their own Node child and reload from a fresh browser context. No demo seed is needed. For browser debugging use `npm.cmd run test:e2e -- --headed`. To select one test use `npm.cmd run test:e2e -- -g toolbar`. On Linux CI, Playwright can install OS packages with `npx playwright install --with-deps chromium`.

If Chromium is already installed separately, set PLAYWRIGHT_CHROMIUM_EXECUTABLE to the complete executable path for the current terminal. Otherwise leave it unset. For Docker-only use the local app for manual checks. For automation use a separate native test database or CI. The Compose database port is deliberately private.

## Coverage map

| Location | What to inspect |
|---|---|
| tests/unit/core.test.ts and guards.test.ts | JWT audience, digest, bcrypt input length, permission checks, membership isolation, relative positions, concurrent insertion and deletion with duplicate updates |
| tests/unit/ui.test.tsx | Accessible dark mode, initials and HTML export sanitization using jsdom and React Testing Library |
| tests/integration/api.test.ts and audit.test.ts | Real Express, Prisma and PostgreSQL with Supertest cookie agents, CSRF and auth failures, grant rotation, comment policy, checkpoints, trash and cascading deletion |
| tests/e2e/session.spec.ts | Independent contexts, editing, cursors, offline synchronization, anchors, reply and resolution, version switch, fresh profile after graceful and forced Node stops, offline tab closure, presence cleanup, viewer protocol-level write rejection, access changes, exports, cache isolation, mobile viewport, toolbar and dashboard, keyboard navigation, cancel and focus behavior, thread edits and export isolation, checkbox alignment, compact layout and inline validation |

For a failed test read the first error and the matching test-results error context. An unavailable database usually affects multiple tests. A missing browser binary or a port in use fails before business assertions. Preserve failing output privately, since test traces can contain credentials. Use [TEST_REPORT.md](TEST_REPORT.md) for the actual execution record.

## Focused frontend checks

Run the three interface regressions with the same disposable local database and Chromium prerequisites.

```powershell
npm.cmd run test:e2e -- -g "keyboard navigation|thread highlights|compact layout"
npm.cmd run build:web
```

The accessibility observations in the [test report](TEST_REPORT.md) came from a separate local Playwright inspection using axe-core 4.14.1. The committed suite checks named controls, keyboard actions and focus, and measures overflow. It does not require axe-core or perform pixel comparisons.
