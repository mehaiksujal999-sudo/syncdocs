# Learn SyncDocs by tracing one draft

Start with [installation](INSTALL.md) and the [demo](DEMO.md). Keep two profiles open. In VS Code use Ctrl+P to jump to a file and Ctrl+Shift+F to find a function. In DevTools open Network for HTTP and WS, and Application for cookies and IndexedDB. Keep credentials out of screenshots.

**Your mental model** has three kinds of state. Metadata such as a document title belongs in PostgreSQL and comes through REST. Editable content belongs to a replicated Y.Doc, with a durable server snapshot and a browser copy. Presence belongs to temporary awareness state. Knowing which category a bug belongs to often tells you the first file to inspect.

## Why these tools

| Tools | Job in this repository |
|---|---|
| React, TypeScript, React Router, Vite | Components, compile-time checks, paths and fast local builds |
| Tailwind, local shadcn-style Input, Radix Dialog, Lucide, Inter | Layout utilities, form controls, accessible modal behavior, icons and typography |
| TanStack Query, React Hook Form, Zod | Cache REST data, collect values and validate untrusted input |
| Node, Express, bcrypt, JWT, Helmet | Request pipeline, password hashing, signed identity and response headers |
| PostgreSQL and Prisma | Durable relational constraints, transactions, binary storage and typed queries |
| Tiptap, ProseMirror, Yjs, Hocuspocus | Structured editing, shared content, conflict resolution and bidirectional transport |
| y-indexeddb, DOMPurify, Turndown | Browser recovery, safe export and format conversion |
| Vitest, Testing Library, Supertest, Playwright | Logic tests, DOM behavior, real API requests and independent browser sessions |
| Docker, Caddy, GitHub Actions | Reproducible services, one public origin and repeatable checks |

## Study sequence

Work through sections 1–5 first. Practice explaining the difference between a database row and a JavaScript object. For sections 6–13 use two browser windows. Revisit the [sequence diagrams](ARCHITECTURE.md) afterwards and redraw them from memory. The snippets below are short excerpts or reduced equivalents. They rely on surrounding code in the listed files.

## 1. Start with the browser

A user needs a page, a session and predictable navigation.

Read [apps/web/src/main.tsx](../apps/web/src/main.tsx), [apps/web/src/pages.tsx](../apps/web/src/pages.tsx), [apps/web/src/api.ts](../apps/web/src/api.ts).

Vite serves the entry module. React mounts the router and QueryClientProvider. The Private component waits for useMe before rendering a dashboard or editor. A redirect carries the original path and fragment so an invitation survives login. React Hook Form collects fields, the Zod resolver displays errors, and the server validates again.

```ts
const Workspace = lazy(() => import('./editor/Workspace'))
```

**Trade-off.** Loading on demand saves initial editor code. A fresh load still needs a network connection. A cached shell would require a policy for offline identity and shared devices.

**Practice.** Trace the URL before and after signing into a private link. Add a password visibility toggle that preserves focus.

## 2. Sessions and password security

HTTP requests arrive independently. The server needs a way to identify the account each time.

Read [apps/api/src/auth.ts](../apps/api/src/auth.ts), [apps/api/src/session.ts](../apps/api/src/session.ts), [apps/web/src/api.ts](../apps/web/src/api.ts).

Registration normalizes the email, hashes the password with bcrypt cost 12 and inserts a user. issue creates a refresh secret, stores its SHA-256 digest and sets two HttpOnly cookies. authenticate verifies the access JWT, then activeSession checks the database. After a 401, api shares one refresh promise within the tab and retries the original request once. Password changes revoke all sessions.

```ts
const token = random()
const tokenHash = hash(token)
const { sid } = z.object({ sid: uuid }).parse(verify(token, 'api'))
```

**Trade-off.** A slow password hash resists guessing. A high-entropy random refresh credential only needs a fast digest for lookup. Database checks add a query but provide prompt revocation. Concurrent tabs can race refresh rotation.

**Practice.** Add an authenticated page listing session creation times and a button to revoke another session. Never return tokenHash.

## 3. REST and runtime validation

The browser can send malformed data even when TypeScript compiles.

Read [apps/api/src/app.ts](../apps/api/src/app.ts), [apps/api/src/endpoint.ts](../apps/api/src/endpoint.ts), [packages/shared/models.ts](../packages/shared/models.ts).

Express applies headers, same-origin checks, rate limits, cookie parsing and a JSON size limit. The route helper validates each path UUID and the request body or query, obtains a session where required and invokes a handler. It serializes Dates and validates the response schema before returning the data envelope. Express 5 forwards rejected handler promises to centralized error middleware. The same definitions yield OpenAPI paths.

```ts
const body = validator.parse(method === 'get' ? req.query : (req.body ?? {}))
```

**Trade-off.** The shared helper reduces drift. A generated schema cannot explain all business rules, such as whether the caller owns the document.

**Practice.** Add a language preference to a profile. Update the database, DTO, route and a Supertest assertion. Regenerate the OpenAPI file.

## 4. PostgreSQL and Prisma

A document needs structured ownership and permissions alongside a binary representation of rich text.

Read [packages/database/prisma/schema.prisma](../packages/database/prisma/schema.prisma), [packages/database/src/index.ts](../packages/database/src/index.ts).

A relational table stores one kind of record. A foreign key links rows, while a unique constraint prevents unwanted duplicates. Prisma generates typed accessors. createDocument inserts the document, its first binary state and an activity event inside a transaction. initial creates a Y.Doc, places XML nodes in the default fragment and encodes it. Two clients opening a fresh document therefore share one initial paragraph.

```ts
const fragment = doc.getXmlFragment('default')
const bytes = Y.encodeStateAsUpdate(doc)
```

**Trade-off.** A transaction commits a group of operations together. A binary column is convenient for recovery but difficult to search with ordinary SQL. The current search filters titles. A substring search can scan many rows.

**Practice.** Use pgAdmin to inspect Document, Member and DocumentState. Compare their keys. Add a derived, permission-aware search index for plain text.

## 5. Dashboard and user-specific organization

Two people can share a document and disagree about whether it is a favorite.

Read [apps/web/src/dashboard.tsx](../apps/web/src/dashboard.tsx), [apps/api/src/documents.ts](../apps/api/src/documents.ts).

React state holds layout, page and filters. A 250 ms timer debounces search. TanStack Query caches by account and filters. The server starts from ownership or membership, then applies view, title and order. It asks for 19 results, returns 18 and uses the last one to indicate another page. A compound user/document key makes stars and recent visits personal. Recent uses lastOpenedAt. Delete puts the item into owner-only trash.

```ts
queryKey: ['documents', user.id, view, sort, q, page]
```

**Trade-off.** Offset pagination is easy to explain but rows can move during sorting. Large queries benefit from keyset pagination. Title changes use request order, so two concurrent renames do not receive CRDT merging.

**Practice.** Star a shared document in one account and inspect the other. Add a sort by owner with a stable tie breaker.

## 6. Rich text and undo

Plain text cannot represent headings, tables, lists and selections.

Read [apps/web/src/editor/Workspace.tsx](../apps/web/src/editor/Workspace.tsx), [apps/web/src/editor/extensions.ts](../apps/web/src/editor/extensions.ts), [apps/web/src/editor/Toolbar.tsx](../apps/web/src/editor/Toolbar.tsx).

Tiptap wraps ProseMirror. Blocks are nodes and styles such as bold are marks. Toolbar actions use a chain that focuses the editor, applies a command and executes it. The Collaboration extension binds that schema to the shared Y.Doc. Its undo manager tracks eligible local changes. The counter reads the initial text when the editor becomes available and subscribes to subsequent updates.

```ts
StarterKit.configure({ undoRedo: false })
Collaboration.configure({ document })
e.chain().focus().toggleBold().run()
```

**Trade-off.** A second history stack could undo remote changes incorrectly. New formatting options must remain understandable to old clients. Word counting uses whitespace, which is imperfect for languages with different boundaries.

**Practice.** Add a second editor window, type in both and undo in one. Explain what disappeared. Try adding a tested subscript mark.

## 7. WebSockets and CRDT convergence

Two connected writers must see each other’s edits without overwriting entire documents.

Read [apps/web/src/editor/live.ts](../apps/web/src/editor/live.ts), [apps/collaboration/src/server.ts](../apps/collaboration/src/server.ts), [tests/unit/core.test.ts](../tests/unit/core.test.ts).

The client requests a short-lived room ticket. A WebSocket starts with an HTTP upgrade and then carries messages in both directions. Hocuspocus handles authentication, initial state exchange and incremental updates. A CRDT is a conflict-free replicated data type. Yjs identifies new structures with a client identifier and logical clock. Inserts retain sequence context. A state vector summarizes known clocks, and delete sets represent removed ranges. Replicas receiving the same updates reach the same content even when messages are duplicated or reordered.

```ts
const a = Y.encodeStateAsUpdate(first)
Y.applyUpdate(second, a)
Y.applyUpdate(second, a)
```

**Trade-off.** This snippet illustrates idempotence. Hocuspocus handles actual synchronization. A deterministic merge might still produce an awkward sentence. There is no automatic resolution of contradictory intent.

**Practice.** In the unit test start with abcd. Insert x before a on one replica and delete b on the other. Predict xacd. Deliver the changes in reverse order, then duplicate them.

## 8. Live cursors and awareness

A collaborator should appear while online and disappear after disconnecting.

Read [apps/collaboration/src/server.ts](../apps/collaboration/src/server.ts), [apps/web/src/editor/extensions.ts](../apps/web/src/editor/extensions.ts), [packages/shared/models.ts](../packages/shared/models.ts).

The caret extension publishes selection information through awareness. The server replaces the outgoing user field with the authenticated name, ID and a repeatable color. The provider’s awareness callback groups visible people by ID. The editor renders selection ranges and cursor labels. The labelColor helper caps brightness for the white type on the labels and initials. The provider and local listeners are destroyed when leaving a room.

```ts
states.set(client, { cursor: state.cursor ?? null, user: context.user })
```

**Trade-off.** Awareness expires independently of saved content. Colors are deterministic and can collide. The server authenticates an account, while a display name is just profile text.

**Practice.** Open two tabs in a single profile and a third tab in another profile. Compare the number of connections, visible people and carets.

## 9. Sharing and access changes

A visible button or copied URL cannot establish permission.

Read [apps/api/src/sharing.ts](../apps/api/src/sharing.ts), [packages/database/src/index.ts](../packages/database/src/index.ts), [apps/collaboration/src/server.ts](../apps/collaboration/src/server.ts).

The single owner creates a random link for an existing normalized address. The database retains a digest. The recipient signs in and redeems the secret once. A transaction marks it used and creates a membership. access checks the current user and mode. Hocuspocus independently checks grant, room, generation and session. A role change rotates the grant UUID and disconnects affected peers.

```ts
connectionConfig.readOnly = doc.role === 'VIEWER'
```

**Trade-off.** Prompt revocation is straightforward inside one process. Multi-worker deployments require coordinated invalidation and fencing. A previously downloaded copy cannot be remotely erased.

**Practice.** Add a confirmation dialog before cancelling a pending invitation, then test the cancelled link from another account.

## 10. Offline storage and status

A train tunnel can interrupt the connection during a paragraph.

Read [apps/web/src/editor/live.ts](../apps/web/src/editor/live.ts), [packages/shared/models.ts](../packages/shared/models.ts), [apps/web/src/editor/Panels.tsx](../apps/web/src/editor/Panels.tsx).

IndexeddbPersistence attaches to the same Y.Doc as the network provider. The key includes account, room and grant. Each local edit reaches the browser store. After a quiet interval, an incremental verifier reads only unseen IndexedDB keys and compares structure clocks and deletions. A network change disconnects or reconnects the provider. The server checks access again before accepting missing changes. Insights reads socket events, sync progress, local status, last success and encoded byte size.

```ts
const key = cacheKey(user.id, d)
const persistence = new IndexeddbPersistence(key, ydoc)
```

**Trade-off.** Opening an existing tab offline differs from starting the entire app offline. The latter needs a cached shell and identity policy. IndexedDB can be evicted. A successful protocol exchange does not prove a database commit.

**Practice.** Observe the three statuses during offline editing and reconnection. Add a measured latency probe only after defining what round trip it observes.

## 11. Storage and shutdown

Writing a full database snapshot for every keystroke is expensive.

Read [apps/collaboration/src/server.ts](../apps/collaboration/src/server.ts), [apps/api/src/server.ts](../apps/api/src/server.ts).

Read [persistence.ts](../apps/collaboration/src/persistence.ts). A new binary delta enters the journal before Hocuspocus acknowledges it. During a room load, the server locks the document and folds persisted updates into the base snapshot. The store hook repeats the same process on a debounce. A transaction rolls back both the snapshot replacement and journal deletion if either write fails.

```ts
const binaryState = new Uint8Array(Y.encodeStateAsUpdate(merged))
await tx.documentState.update({ where, data: { binaryState, dirty: true } })
await tx.documentUpdate.deleteMany({ where })
```

**Trade-off.** The journal adds a database round trip to edits and a validation replica per active writing room. Compaction reduces full-state writes. An unacknowledged edit may already be committed, so duplicate handling is essential.

**Practice.** Read the forced termination Playwright test. Explain how the new browser can recover the draft when the full snapshot has not yet changed.

## 12. Comments and relative positions

Fixed indexes drift as collaborators insert or delete words before a highlight.

Read [apps/web/src/editor/Comments.tsx](../apps/web/src/editor/Comments.tsx), [apps/api/src/comments.ts](../apps/api/src/comments.ts).

selection reads ProseMirror positions. The binding mapping converts each to a Yjs relative position. The client encodes both anchors and sends a short quote with the message. locate decodes the anchors against the current fragment. An unavailable range or older generation displays the original excerpt. The client polls the authenticated discussion list every three seconds while open. The useAnchors hook converts the visible unresolved ranges to ProseMirror decorations. Those highlights disappear when the panel closes and produce no shared edits. Export reads the document model so the highlights stay out of HTML. Authors can edit their messages, owners can moderate, and editors can reply or resolve.

```ts
absolutePositionToRelativePosition(pos, state.type, state.binding.mapping)
```

**Trade-off.** Relative positions preserve references during many concurrent edits. They cannot identify a writer’s intended passage after arbitrary replacement. Polling introduces delay and database load.

**Practice.** Create a thread on the middle of a sentence. Insert text before it, navigate to the excerpt, then remove the original selection. Test the fallback.

## 13. Time travel with versions

Applying an old CRDT update merges it with the present and usually leaves later content intact.

Read [apps/api/src/history.ts](../apps/api/src/history.ts), [apps/collaboration/src/server.ts](../apps/collaboration/src/server.ts), [apps/web/src/editor/Panels.tsx](../apps/web/src/editor/Panels.tsx).

The server takes periodic checkpoints of dirty states and lets owners capture named versions. Preview creates a separate Y.Doc with a read-only editor. Restore takes a barrier, disconnects peers, captures the current bytes and commits a generation increment, replacement state, safety version and log. Old clients revalidate and mount a separately keyed room. Earlier grant and generation values cannot authorize an old write.

```ts
const generation = doc.generation + 1
const binarySnapshot = await fold(tx, doc)
```

**Trade-off.** Whole snapshots cost space. Versions cover content only. An offline writer might have changes that never reached the old server generation. Those edits stay isolated.

**Practice.** Restore while a collaborator is offline. Inspect the two cache keys on reconnect. Design a manual export flow for stranded edits without merging them automatically.

## 14. Exports and activity

People need portable files and a short explanation of administrative changes.

Read [apps/web/src/editor/exports.ts](../apps/web/src/editor/exports.ts), [apps/web/src/editor/canvas.css](../apps/web/src/editor/canvas.css), [apps/api/src/history.ts](../apps/api/src/history.ts).

The browser serializes from the current editor. DOMPurify filters HTML and an allowlist narrows styles. Turndown converts the clean tree to Markdown. Plain text uses getText. Printing hides the surrounding interface. Separately, log writes action summaries in PostgreSQL and the Activity panel retrieves a page at a time.

```ts
const html = clean(editor.getHTML())
const text = editor.getText()
```

**Trade-off.** Markdown cannot represent every mark. Printed pages depend on browser settings. Activity captures meaningful changes without preserving each keystroke. Permanent deletion removes the log.

**Practice.** Add an HTML export test that keeps a valid HTTPS link and a table but removes event attributes. Explain why escaping remains necessary.

## 15. Testing and deployment

A successful compilation cannot tell you whether two browsers converge after a service restart.

Read [tests/e2e/session.spec.ts](../tests/e2e/session.spec.ts), [playwright.config.ts](../playwright.config.ts), [Dockerfile](../Dockerfile), [docker-compose.yml](../docker-compose.yml), [Caddyfile](../Caddyfile), [.github/workflows/ci.yml](../.github/workflows/ci.yml).

Vitest runs isolated logic and DOM checks. Supertest exercises Express against a real database. Playwright creates independent contexts, deliberately disconnects one, verifies convergence and tests a direct provider write as viewer. The restart scenario opens a fresh profile so an old local cache cannot fake persistence. The production build compiles the server and bundles frontend routes. Caddy forwards HTTPS and WSS to the right port.

```ts
await b.context().setOffline(true)
await put(b, ' offline')
await b.context().setOffline(false)
```

**Trade-off.** A single-machine test does not measure distributed load. The deployment guide separates local configuration checks from public deployment. New infrastructure needs restore rehearsals and monitoring.

**Practice.** Run the suite against a separate test database. Add another browser project or a long-document test and report the actual result with the environment.

## Explain it without notes

Trace one character from a keyboard event to the second screen, then trace a rename. Point to the database row for each. Explain which requests can fail after a permission change. Finish by demonstrating that opening an old checkpoint in preview never mutates the live editor. Compare your explanation with the [interview guide](INTERVIEW_GUIDE.md).
