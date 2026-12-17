# SyncDocs

**Write together. Work anywhere.**

SyncDocs is a collaborative rich-text editor for teams that need to write together through intermittent connectivity. Instead of exchanging competing copies of a file, writers edit one shared draft, discuss selected passages and return to recoverable checkpoints.

[Interface and screenshots](docs/UI_REVIEW.md) · [Audit findings](docs/AUDIT.md) · [Windows setup](docs/INSTALL.md) · [Demo walkthrough](docs/DEMO.md) · [Architecture](docs/ARCHITECTURE.md) · [Test evidence](docs/TEST_REPORT.md) · [Deployment](docs/DEPLOYMENT.md)

![Editor showing the demo launch brief with a discussion attached to a sentence](docs/screenshots/editor.png)

## Using the workspace

Search with **Ctrl+K** or **Command+K** and start a document with **Alt+N**. Star a document to add it to Quick access. On a phone, use the toolbar arrows or swipe to reach more tools. Select text, open Comments and start a discussion. Click a highlighted excerpt to return to its source.

The [interface guide](docs/UI_REVIEW.md) includes screenshots from two signed-in Chromium profiles. The walkthrough added a document, a checklist, a reply and checkpoints to the local seed. The [test report](docs/TEST_REPORT.md) records the frontend regression suite.

## What to try first

Open **Product launch brief** in two independent profiles. Disconnect one profile, type in both windows, then reconnect. The document should contain both changes. Next, disconnect one profile again and restore a saved version from the owner profile. Old-generation edits should stay out of the restored draft. These two cases demonstrate when merging is appropriate and when it would violate the owner’s intent.

| Capability | Implementation |
|---|---|
| Shared writing | Tiptap and Yjs over Hocuspocus, live cursors, selections, distinct user count, local undo and redo |
| Document management | Private creation, rename, duplication, personal stars, recent visits, shared view, title search, sorting, grid/list layouts, trash, restore and permanent deletion |
| Formatting | Headings, marks, font sizes, text and highlight color, alignment, task lists, ordered and bullet lists, quotes, code, links, tables, dividers, focus mode and counters |
| Access control | Owner, editor and viewer roles, expiring invitation links for existing accounts, grant rotation and live socket eviction |
| Discussion | Anchored threads, replies, editing, deletion, resolve and reopen, quoted fallback when an anchor is unavailable |
| Recovery | Account-scoped IndexedDB, named versions, periodic checkpoints, preview, transactional generation changes and a pre-restore snapshot |
| Diagnostics | Collaboration Insights exposes socket state, sync progress, distinct users, local persistence, reconnect attempts, last sync, generation and encoded size |
| Export | Sanitized HTML, plain text, Markdown and browser Print / Save PDF |

## Quick start

Use Node.js 24 LTS, version 24.14 or later in the 24.x line. Open the directory containing this README and the root package.json. On Windows, `npm.cmd` works if PowerShell blocks npm.ps1.

### Upgrading from the original archive

Keep your private .env and database backup. Stop the old backend before applying both migrations. Use `npm.cmd run setup:upgrade` to add a separate Compose bootstrap password to an existing .env. Read [existing-volume instructions](docs/DEPLOYMENT.md) before upgrading Docker. The restore request now requires expectedGeneration. Deploy the new frontend and backend together.

### Run with Docker Desktop

```powershell
npm.cmd run setup
docker compose config --quiet
docker compose up --build -d
docker compose ps
```

Once the backend is healthy, optionally run `docker compose exec backend npm run db:seed`. The local setup script creates a private .env with random secrets and refuses to overwrite an existing file. Compose starts PostgreSQL and runs migrations, then starts REST and collaboration together and serves the frontend through Caddy. Stop with `docker compose down`.

### Run directly in VS Code

Install PostgreSQL 17 and run `npm.cmd run setup` once. Create a login role named syncdocs with the generated POSTGRES_PASSWORD, then create a syncdocs database owned by that role. [Step-by-step SQL instructions](docs/INSTALL.md) cover this process.

```powershell
npm.cmd ci
npm.cmd run db:generate
npm.cmd run db:migrate
npm.cmd run db:seed
npm.cmd run dev
```

The seed command is optional. Open [the editor workspace](http://localhost:5173), [Swagger UI](http://localhost:5173/api/docs/) or [readiness](http://localhost:5173/api/v1/ready). In native mode the internal ports are 4000 for Express, 1234 for WebSockets and 5432 for PostgreSQL.

### Development-only accounts

The three accounts share the local password `WriteTogether!42`. Open the same seeded document in separate browser profiles.

| User | Email | Role on Product launch brief |
|---|---|---|
| Maya Kapoor | owner@syncdocs.test | Owner |
| Noah Chen | editor@syncdocs.test | Editor |
| Ava Patel | viewer@syncdocs.test | Viewer |

Production requires a separate database. The server refuses startup with these demo accounts in production.

![Grid view with document actions, shared status and personal stars](docs/screenshots/dashboard.png)

## System architecture

```mermaid
flowchart TD
  UI["React workspace"] -->|"HTTPS metadata, tickets"| Edge["Vite or Caddy"]
  Editor["Tiptap + Yjs"] <-->|"WSS /collab"| Edge
  UI --- Editor
  Editor <--> Local[("Account + grant + generation in IndexedDB")]
  Edge --> API["Express /api/v1"]
  Edge <--> Hub["Hocuspocus rooms"]
  API -->|"Freeze, snapshot, disconnect"| Hub
  API --> Gate["Session and document access"]
  Hub --> Gate
  Hub -->|"Journal and compacted state"| DB[("PostgreSQL")]
  API -->|"Prisma transactions"| DB
  Gate --> DB
```

The npm workspaces use one pinned dependency graph and a shared package-lock.json. The server uses a modular monolith with two listeners. This keeps version and permission coordination local to one process. Each component has a clear responsibility.

| Path | Responsibility |
|---|---|
| apps/web | React 19, TypeScript, React Router, Vite 8, Tailwind 4, Inter, Lucide, local shadcn-style input, Radix dialogs, React Hook Form, TanStack Query, Tiptap 3 and y-indexeddb |
| apps/api | Express 5, JWT and bcrypt sessions, Zod validation, resource policies, Swagger, services and startup |
| apps/collaboration | Hocuspocus 4, Yjs 13, WebSocket admission, grant checks, awareness, state storage, checkpoint scheduler and restoration barrier |
| packages/database | Prisma 6, PostgreSQL schema and migration, seed, access rules and initial Yjs content |
| packages/shared | Zod schemas, DTO types, room names and cache keys |
| tests | Vitest, React Testing Library, Supertest and Playwright |
| docs | Architecture diagrams, API specification, deployment, learning material and test report |

### Why a CRDT?

A shared text value cannot safely be overwritten by whichever writer submits last. Yjs assigns identities to document structures. If one writer inserts x before abcd while another deletes the original b, both should see xacd after exchanging changes. The unit tests include this case with repeated delivery. Hocuspocus handles initial state exchange and incremental updates. Cursor positions use awareness and stay out of PostgreSQL.

### Offline and recovery

1. The authenticated editor loads current document metadata and opens the IndexedDB store for the account, document, generation and grant.
2. Edits update the local Y.Doc even when the connection drops. The browser reports local persistence separately from protocol synchronization.
3. On reconnect the client requests a fresh ticket. The server rechecks access before allowing convergence.
4. A restore starts a new generation after retaining the previous server draft. Superseded clients cannot replay their cached changes into it.

A cold start requires connectivity. New update bytes are committed to a PostgreSQL journal before normal protocol acknowledgement. A debounced operation compacts those bytes into DocumentState. Changes that never reach the server depend on the browser store.

### Authorization and database design

The browser receives HttpOnly access and rotating refresh cookies. Mutations require a custom header and an allowed Origin. A separate short-lived WebSocket ticket binds the session, room generation and grant. The server derives privileges from PostgreSQL, applies Hocuspocus read-only mode and closes affected sessions on permission changes. See [SECURITY.md](docs/SECURITY.md).

```mermaid
erDiagram
  User ||--o{ Session : signs_in
  User ||--o{ Document : owns
  User ||--o{ Member : joins
  Document ||--o{ Member : grants
  Document ||--o{ Invitation : offers
  User ||--o{ Invitation : creates
  Document ||--|| DocumentState : stores
  Document ||--o{ DocumentUpdate : journals
  Document ||--o{ Version : preserves
  User o|--o{ Version : names
  Document ||--o{ Comment : anchors
  User ||--o{ Comment : writes
  Comment ||--o{ Reply : contains
  User ||--o{ Reply : writes
  Document ||--o{ Favorite : starred
  User ||--o{ Favorite : stars
  Document ||--o{ Recent : opened
  User ||--o{ Recent : visits
  Document ||--o{ Activity : records
  User o|--o{ Activity : performs
```

A DocumentState row stores recoverable Yjs bytes. Version rows contain complete checkpoints. The design avoids an ever-growing per-keystroke log. Membership, favorites and recents enforce per-user uniqueness. [Database design](docs/DATABASE.md) covers indexes, deletion behavior and migrations. [Architecture](docs/ARCHITECTURE.md) includes authentication, editing, offline and authorization sequences.

## Configuration reference

| Variable | Local meaning |
|---|---|
| NODE_ENV | development, test or production |
| APP_ORIGIN | Exact public browser origin, default http://localhost:5173 |
| API_PORT / WS_PORT | Native REST and socket ports. Compose fixes these internally at 4000 and 1234. |
| POSTGRES_USER / POSTGRES_DB / POSTGRES_PASSWORD | Application database owner and native connection settings. |
| POSTGRES_ADMIN_PASSWORD | Separate PostgreSQL bootstrap password in new Compose volumes. Never passed to the app container. |
| TEST_DATABASE_URL | Optional local disposable test database. Tests reserve the syncdocs_test schema. |
| DATABASE_URL | Native Prisma connection string. Compose constructs its own URL against db. |
| JWT_SECRET | Private signing key, minimum 40 characters. Setup generates 36 random bytes as hex. |
| VITE_GITHUB_URL | Optional full HTTPS GitHub repository link. Public at build time. |
| TRUST_PROXY | Native proxy hops, usually 0. Compose sets 1 behind Caddy. |
| ALLOW_DEMO_SEED | Local seed opt-in. Setup enables it. Disable for deployment. |
| SITE_ADDRESS | Caddy listens on :80 locally. Use a domain in production. |
| HTTP_BIND / HTTPS_BIND | Compose host bindings. Default to loopback ports 5173 and 5443. |
| PLAYWRIGHT_CHROMIUM_EXECUTABLE | Optional local Chromium executable override for tests |

## Tests and API

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npx.cmd playwright install chromium
npm.cmd run test:e2e
npm.cmd run build
npm.cmd run api:spec
```

Use a disposable local database. The browser suite runs its own servers. [Testing instructions](docs/TESTING.md) and [execution results](docs/TEST_REPORT.md) distinguish local checks from untested infrastructure. [API overview](docs/API.md) includes examples and links to the [OpenAPI 3.1 contract](docs/openapi.json). All application resources live under /api/v1.

## Engineering choices and limitations

- Rich-text history uses Yjs undo. Named versions capture full snapshots. Title changes use ordinary REST semantics.
- Comments use relative positions with a short quote. While open, the sidebar polls every three seconds. It can lag behind live text.
- Local caches are isolated by account and grant. Authorized copies on a device cannot be remotely erased. Old-generation offline work needs a manual recovery feature.
- PDF uses the browser print dialog. Markdown loses color, size, alignment and some complex tables. Plain text drops formatting. Exports omit discussion and history.
- The current deployment uses one backend process. Large offline updates can exceed the 2 MiB socket limit. Full-state snapshots, per-write database checks and retained history have scaling costs.
- No email verification, password reset, shared Redis tier, offline application shell, load-test results or hosted release are included.

Next priorities are old-draft recovery, storage quotas and verified email ownership. The [scale plan](docs/ARCHITECTURE.md) explains room ownership and multi-worker coordination.

## Publish and learn

- [GitHub publishing commands](docs/GITHUB.md) and [contributing](CONTRIBUTING.md)
- [Single-host deployment and HTTPS](docs/DEPLOYMENT.md)
- [Beginner-to-advanced walkthrough](docs/LEARNING_GUIDE.md)
- [66 interview questions and project pitches](docs/INTERVIEW_GUIDE.md)
- [Resume, LinkedIn and demo script](docs/PORTFOLIO.md)
- [Implementation status](PROJECT_STATUS.md) and [MIT license](LICENSE)

![SyncDocs landing page](docs/screenshots/landing.png)
