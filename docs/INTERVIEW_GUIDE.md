# SyncDocs interview preparation

Use the scripts as practice prompts. Describe only the work you understand and can reproduce. Explain where you used development tools or AI assistance when asked. Have two profiles and a disposable draft ready.

## 30 seconds

“SyncDocs is a collaborative editor built with React, TypeScript, Node and PostgreSQL. Several people can edit one draft, comment on a passage and keep writing during a temporary disconnection. Yjs merges concurrent edits, while Hocuspocus handles live communication. The part I’d like to show is version restoration. A new generation prevents an old offline session from silently putting discarded edits back into the document.”

## One minute

“Imagine two classmates editing the same project report. One loses Wi-Fi on a train. SyncDocs keeps the document open and writes local updates to IndexedDB. The other person can continue online. When the connection returns, Yjs integrates both sets of edits.

I used REST for sessions, document lists, sharing and discussion threads. The server checks permissions again on WebSocket connections, so hiding an edit button is only a usability choice. PostgreSQL stores binary document state and recoverable versions. Collaboration Insights shows connection, cache and synchronization information. The tests use separate browser profiles, a direct viewer client and a fresh login after restarting the server. The current design has a single backend writer and a journal that records changes before snapshot compaction.”

## Three-minute technical walkthrough

“SyncDocs addresses a problem I’ve seen in group projects. Several people send copies of a report, and someone has to merge them at the end. With SyncDocs the group works in one shared document. I’ll demonstrate two accounts editing, then take one offline.

The frontend is React with TypeScript. React Router protects private pages, TanStack Query caches the dashboard and Tiptap manages rich text. The server has two listeners inside one Node process. Express handles request-response operations such as creating a document or inviting somebody. Hocuspocus runs a persistent WebSocket room for each document generation.

When I create a document, a transaction inserts its metadata, an initialized Yjs state and a log event. Only the server creates the first paragraph. When a second user opens it, the app checks membership and requests a short-lived ticket. The socket checks the current session and grant independently. Viewers receive a read-only connection. Changing a role rotates the membership grant and closes the socket.

The text is represented as Yjs structures. Edits have stable identities, so concurrent changes can be integrated without repeatedly replacing the whole file. Cursor awareness travels separately. If I disconnect one browser, its local document remains editable and gets persisted to IndexedDB. The service authorizes the user again before accepting changes on reconnect.

One of the hardest parts is rollback. Replaying yesterday’s update would merge it with today’s draft. Instead, the server pauses that room, saves a safety checkpoint, replaces the binary state and increments a generation number in one transaction. The previous browser cache and ticket then belong to a different generation.

To verify this, the browser tests edit concurrently, disconnect one profile, restore a checkpoint and check that the superseded text stays out. They also restart the server and open the document in a new profile. That last detail prevents a local cache from hiding a storage bug.

The server commits new edits to an update journal before acknowledging them. It can then compact several edits into one snapshot. I would measure the latency cost of that decision next. For multiple workers, I’d also need coordinated ownership and revocation before adding replicas.”

## Whiteboard order

1. Draw two browsers with Tiptap and IndexedDB, then one proxy with two paths.
2. Add Express, the WebSocket hub and their shared permission checks. Label the control path used to close active sessions.
3. Draw User, Session, Document, Member, DocumentState and Version. Explain which fields enforce uniqueness.
4. Trace a login, ticket request, initial sync and one incremental update. Separate awareness from content.
5. Introduce a partition. Reconnect once with the original generation and once after a restore. Explain the different outcomes.
6. Mark failure points, unsaved writes, growth of version storage and single-writer limits. Propose one improvement and its cost.

## 66 questions with answers

## JavaScript, TypeScript and React

**1. What runs when you enter a document URL?**

React Router matches /doc/:id. Private checks the session, Workspace queries metadata, Room opens a provider and Canvas binds the editor after content is available.

**2. What is a closure here?**

A function keeps access to the variables around it. The offline and online handlers close over their provider and document ID. Cleanup removes those same functions.

**3. Why use async/await?**

Network and database results arrive later. Await suspends the current async function so other work can proceed. A thrown error becomes a rejected promise.

**4. Does TypeScript validate an incoming HTTP body?**

Its types disappear at runtime. Zod parses the actual values. The shared schemas also produce inferred TypeScript types.

**5. Why use a union for document roles?**

The three allowed strings restrict branches at compile time. Runtime code derives the role from ownership or a validated membership row.

**6. What state belongs in React?**

Open panels, theme, sort order and dialog visibility are UI concerns. TanStack Query tracks REST resources. The rich-text replica lives in Yjs.

**7. Why key the room by account, document, generation and grant?**

React remounts the room when any of those change. This destroys the previous provider and prevents binding a new grant to an old cached document.

**8. Why debounce search?**

Waiting 250 ms after the last keystroke avoids a request for every intermediate prefix. The query key separates results for different users and filters.

**9. What is an effect cleanup?**

It is the callback returned from useEffect. The live hook clears timers, unregisters connectivity handlers, destroys the provider and releases its Y.Doc.

**10. Why use React Hook Form?**

It tracks field values, validation and submission state. The auth screen connects it to Zod and uses native input labels.

**11. How do you avoid an empty word count after refresh?**

Read editor.getText as soon as an editor instance is available and subscribe to subsequent updates. Waiting for the first keystroke misses preloaded text.

**12. How would you improve accessibility?**

Start with accessible names, native controls, focus indicators and Radix modal focus management. Then run a screen reader pass and add automated accessibility checks.

## Node, Express and REST

**13. Why two listeners in a single runtime?**

The REST API can freeze a room, capture unsaved in-memory state and evict sockets directly. The cost is one failure domain and a single-writer deployment.

**14. How can Node handle several sockets?**

The event loop schedules callbacks around asynchronous I/O. CPU-heavy Yjs serialization, password hashing or a large JSON parse can still slow other work.

**15. What does middleware do?**

It handles cross-cutting concerns before a route or after an error. This app applies Helmet, Origin checks, rate limits, body parsing and cookies.

**16. Why use HTTP for titles but a WebSocket for text?**

A title rename is an occasional resource mutation. Text changes and cursor movement need live messages in both directions.

**17. How do you prevent disclosing internal errors?**

Expected failures have explicit statuses and short safe messages. The error middleware logs limited error metadata and uses a generic message for unexpected failures.

**18. Which operations are idempotent?**

Star uses a unique key with upsert and unstar uses deleteMany. Repeating create or duplicate can make another document. Invitation acceptance succeeds only once.

**19. How is Swagger kept current?**

The route wrapper derives OpenAPI parameters, bodies and responses from the schemas used for validation. The CI definition regenerates the file and checks the diff.

**20. What is readiness versus liveness?**

Liveness confirms the process responds. Readiness checks the user, state and journal schema so an unavailable database or missing schema can block routing.

**21. When do you use 401, 403 and 404?**

401 asks for valid authentication. 403 rejects a disallowed operation. An inaccessible document usually yields 404 so strangers cannot enumerate private titles.

## Data modeling and transactions

**22. Why PostgreSQL?**

Ownership, membership, comments and history need constraints and transactions. PostgreSQL can store binary Yjs updates alongside the relational rows.

**23. What does Prisma generate?**

It creates a typed database client from the schema. Migrations are separate SQL artifacts that change the database itself.

**24. Why keep ownerId on Document?**

One required foreign key encodes a single owner. The Member table then needs only editor and viewer grants.

**25. Why use compound keys?**

A user should have at most one star or recent-visit record for each document. A compound primary key enforces that even under concurrent requests.

**26. Why is the document state separate?**

Dashboard queries should fetch small metadata. Storing bytes separately reduces accidental large reads and keeps the persistence path explicit.

**27. What is a transaction in this app?**

Creating a document inserts the row, initial state and activity together. If one operation fails the database rolls the whole transaction back.

**28. What if two people redeem one invitation simultaneously?**

Both requests can read the record. A conditional update must affect exactly one unused invitation for acceptance to proceed. The unique membership constraint provides another defense.

**29. What indexes support history?**

A compound index on document ID and creation time serves recent versions for one document. Similar indexes serve comments and activity.

**30. Where could SQL performance degrade?**

Case-insensitive substring search can require a scan, high offsets need skipped rows, and per-write checks can contend on heavily edited rows. Measure each path before changing it.

**31. What does permanent delete remove?**

The document and cascading children, including nested replies, membership, snapshots, activity and favorites. The owner must move it to trash first.

## Authentication and security

**32. What is authentication versus authorization?**

Authentication determines who is making the request. Authorization decides if that account may read, edit or administer the specific document.

**33. Why hash passwords with bcrypt?**

Its adjustable work factor makes repeated guesses expensive. The app uses cost 12 and rejects new passwords over 72 encoded bytes to avoid silent truncation.

**34. Why hash refresh tokens with SHA-256?**

The token contains 256 bits from a cryptographically secure random generator. A fast digest allows indexed lookup without storing the bearer value.

**35. What does the JWT prove?**

A valid signature, issuer, audience and expiry identify a session claim signed by this application. The server still checks the session and current role.

**36. Why use two cookies?**

The access token expires after 15 minutes. The more restricted refresh cookie rotates to obtain new access credentials within the fixed 30-day session.

**37. Why protect against CSRF?**

Browsers attach cookies automatically. The server requires the configured Origin and a custom header on mutations and does not grant cross-origin access.

**38. How is a WebSocket authenticated?**

The app requests a short-lived ticket using authenticated REST. Hocuspocus receives that token during auth and checks session, document, grant, generation and actual room name.

**39. How do you stop a custom viewer client?**

The server configures readOnly in Hocuspocus and checks write permissions under a database lock. A test directly changes a viewer Y.Doc and checks independent views and persisted state.

**40. Can a user fake a cursor name?**

The server overwrites incoming awareness identity with the authenticated account details. Display names remain user-editable, so authorization always uses the account ID.

**41. What happens if the link leaks?**

An invitation is email-bound and single-use with a 48-hour expiry. A plain document link grants nothing. Unverified account emails remain a reason to add email verification before a broad release.

## WebSockets, CRDTs and offline recovery

**42. What is a CRDT?**

A conflict-free replicated data type has merge rules that let independent replicas converge once they receive equivalent updates. Yjs supplies the data type and update algorithms.

**43. What is a state vector?**

It summarizes how far a replica has progressed for each Yjs client. Peers use that knowledge to send missing structures, with deletion information transferred separately within the update format.

**44. Can you explain an insertion and deletion example?**

Both copies start with abcd. One inserts x before a. Another deletes the original b. They exchange updates in either order and obtain xacd, as covered in the unit test.

**45. What happens when two users insert at the same position?**

Yjs uses stable item identities and ordering rules to pick a deterministic sequence. Both inserts can survive, although the resulting sentence may need review.

**46. What happens if an update arrives twice?**

Yjs recognizes structures it already has. Reapplying the same update does not duplicate those characters.

**47. How is this different from a last-writer-wins document?**

Replacing the entire value can discard another writer’s concurrent changes. The Yjs representation merges structures. The smaller title field still uses ordinary PATCH semantics.

**48. What is operational transformation?**

OT transforms operations against concurrent changes, often with central ordering. Yjs is a CRDT implementation and fits a client that may work independently while offline.

**49. What does awareness store?**

Transient user details, cursor and selection state. These are broadcast separately from durable document structures and removed on disconnect or expiry.

**50. How does offline editing work?**

The live editor keeps a local Y.Doc and y-indexeddb appends updates. When connectivity returns the provider obtains a new ticket and exchanges missing changes.

**51. Can the user start the app while completely offline?**

A cold start still needs the page and an authenticated metadata request. Temporary disconnections in an open editor are supported. IndexedDB also supports recovery after an online reload.

**52. Why use relative positions for comments?**

A numeric offset shifts when someone inserts text before the selection. Relative positions attach to the shared structures and can be mapped back to editor offsets.

**53. What happens if the passage is deleted?**

If anchors cannot resolve to a meaningful range, or their generation changed, the UI shows the stored quote and disables navigation. A partial replacement can still shift semantic meaning.

**54. Why can’t applying an old update restore a version?**

It merges with known structures. It does not remove everything that happened later. A controlled generation switch replaces authoritative bytes and separates old replicas.

**55. What happens to edits from a stale offline tab?**

The old grant or generation fails ticket validation. Its changes stay isolated in the previous browser store. The UI lacks an automatic export for those stranded edits.

**56. What exactly does Synchronized mean?**

The provider completed its protocol exchange with no pending change signal. New write acknowledgements follow journal commits. Snapshot compaction and backups are separate.

## Reliability, tests and operations

**57. What is the write policy?**

The server journals each new binary delta in PostgreSQL before protocol acknowledgement. After 450 ms of quiet, with a two-second maximum scheduling delay, it folds the journal into one state row. This trades per-write transaction cost for recovery before compaction.

**58. How do automatic checkpoints work?**

A worker runs every 30 seconds and claims up to 50 changed states whose previous checkpoint is at least five minutes old. It stores recoverable snapshots rather than a version per character.

**59. What do you test with Supertest?**

The actual Express router, cookies, validation, permissions, database effects, transactions and failure codes. Browser behavior needs a separate test.

**60. How do you know the restart test isn't reading cache?**

The test closes both pages, restarts Node against the same PostgreSQL database and signs in through a fresh browser context with no previous IndexedDB replica.

**61. How do you simulate two real users?**

Separate Playwright browser contexts have independent cookies and storage. The test uses a real invitation, interleaved editing and an offline context.

**62. What is the purpose of Collaboration Insights?**

It exposes observable connection state, distinct people, sync state, cache status, reconnect attempts, encoded byte size and generation. It avoids inventing latency or durability metrics.

**63. Why place Caddy in front?**

It serves the static frontend, terminates TLS and proxies HTTP and socket upgrades through one origin. This simplifies browser cookies and deployment.

**64. How would you scale to more backend instances?**

Route each room to a fenced writer. Distribute revocations, use durable update replay and compact under a lock. Redis can relay messages but pub/sub by itself cannot guarantee recovery.

**65. What is the biggest production risk?**

For sensitive documents I would address unverified email ownership, cache privacy, unbounded storage and crash durability before expansion. I would measure per-write transaction cost under realistic load.

**66. How would you measure collaboration latency?**

Record a tagged change in one browser and its observation in a second with a shared test clock or a measured echo. Separate network propagation from persistence delay and publish distributions only after running the experiment.

## Follow-up demonstrations

- If asked whether anyone can use the shared URL, open the invitation under a different account and show rejection.
- If asked how you distinguish local persistence and server sync, disconnect one browser and open Insights.
- If asked which problem you debugged, describe the mobile navigation overlay caught by Playwright or the counter initialization bug found in a preloaded draft. Explain the regression check.
- If asked about trade-offs, compare periodic full snapshots with a durable incremental journal. Account for replay time, compaction, failure recovery and operational cost.
