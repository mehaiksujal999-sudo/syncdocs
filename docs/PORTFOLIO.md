# SyncDocs · Portfolio kit

Use the wording you can demonstrate and explain. Replace the repository and demo fields with real links before sharing. If an interviewer asks how you built it, describe your use of AI assistance and the parts you reviewed, changed and tested.

## Resume

**SyncDocs | Real-Time Collaborative Document Editor**

React, TypeScript, Node.js, Express, PostgreSQL, Prisma, WebSockets, Hocuspocus, Yjs, IndexedDB, Tiptap, Vitest, Playwright, Docker

- Built a full-stack document editor with simultaneous rich-text editing, live cursors and selection awareness using Yjs and Hocuspocus.
- Implemented versioned REST APIs, rotating refresh credentials and role-based access checks on HTTP requests and WebSocket connections.
- Integrated account-scoped IndexedDB persistence to merge disconnected edits after reauthorization and reconnection.
- Designed a transactional version restore that preserves the previous draft and isolates stale client updates using document generations.
- Tested collaboration and recovery through independent Playwright browser sessions, including permission changes and a fresh login after a Node server restart.

For a compact one-page resume, choose three bullets. For backend roles lead with authorization and restoration. For frontend roles lead with the shared editor, local persistence and reconnection state.

## LinkedIn Projects entry

**Title**
SyncDocs | Real-Time Collaborative Document Editor

**Description**
SyncDocs lets several writers work on the same document, attach discussions to selected passages and continue editing through a temporary loss of connectivity. I used Yjs for merging concurrent edits, Hocuspocus for WebSockets, and PostgreSQL for permissions, binary snapshots, threads and history. The Collaboration Insights panel makes synchronization and local persistence visible during a demo.

**Skills**
TypeScript, React, Node.js, REST APIs, WebSockets, PostgreSQL, Prisma, concurrency, offline-first design, authorization, integration testing, Playwright, Docker Compose.

## Suggested post

What happens when one person restores a shared document while another is editing offline?

That question became the most interesting part of my SyncDocs project. I wanted two people to keep writing through a connection drop and still have a safe way to return to an earlier draft.

SyncDocs uses Yjs to combine concurrent edits. When an owner restores a version, the server saves the current draft and switches the document to a new generation. A disconnected tab has to reauthorize before it can sync. That keeps superseded changes out of the restored draft.

I also added a panel that shows the connection, active collaborators, browser cache and synchronization state. The Playwright tests cover two independent writers, a viewer, offline changes, revocation and restart recovery.

I’m a final-year Computer Science Engineering student exploring entry-level full-stack and backend engineering opportunities. I’d welcome feedback on the next design question. How would you help a writer recover an isolated offline draft without silently merging it into the restored version?

Project code [add verified repository link]
Demo [add video link or remove this line]

#FullStackDevelopment #TypeScript #WebSockets #SoftwareEngineering

## 90-second recording plan

| Time | Show | Explain |
|---|---|---|
| 0–10 s | Two profiles and the same draft | The problem of conflicting copies |
| 10–25 s | Two cursors editing one paragraph | Incremental updates and convergence |
| 25–45 s | Offline writer, online edit, reconnect | IndexedDB and the sync indicators |
| 45–60 s | Select a phrase, comment, insert earlier text | Relative anchors |
| 60–75 s | Save, change, preview and restore | Generation change and safety checkpoint |
| 75–90 s | Viewer mode and test output | Server permission checks and verification |

Capture a disposable document. Hide profile details, .env, invitation URLs and authentication headers.

## Portfolio case study

**Problem**
File exchanges create conflicting copies, especially when writers disconnect.

**Solution**
A shared structured document with local recovery, comments, owner-controlled invitations and named history.

**Architecture**
React handles the interface. A shared Node process runs Express and a separate WebSocket listener. Yjs represents content. PostgreSQL stores recoverable bytes and relational metadata. Caddy provides the same-origin deployment route.

**Engineering challenges**
Concurrent edits need deterministic merging. Comment highlights need stable anchors. A rollback must exclude obsolete updates. The solution combines Yjs relative positions, permission-bound collaboration tickets and generation-guarded persistence. A PostgreSQL journal preserves accepted edits while delayed compaction updates the full snapshot. Unsent changes still depend on device storage.

**Links**

- Repository — [replace with the published URL]
- Live application — [replace after a verified deployment]
- [Dashboard screenshot](screenshots/dashboard.png)
- [Editor screenshot](screenshots/editor.png)
- [Architecture](ARCHITECTURE.md)
- [Test evidence](TEST_REPORT.md)
