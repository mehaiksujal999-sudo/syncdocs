# How SyncDocs works

## 1. Runtime topology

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

One TypeScript monorepo, one Node process with two listeners, one PostgreSQL database. The backend launcher in `apps/api/src/server.ts` owns startup and shutdown. Express handles metadata while Hocuspocus owns the live Y.Doc. The two services share an authorization module and an in-process control path. This lets ownership changes find sockets immediately and lets a named checkpoint fold acknowledged edits still waiting for compaction. Run exactly one backend replica. Separate writers would not share live awareness, in-memory room state or revocation notifications.

The independent database relationship diagram is in [DATABASE.md](DATABASE.md).

## 2. Authentication

```mermaid
sequenceDiagram
  participant User as Browser
  participant API as Express
  participant DB as PostgreSQL
  participant Hub as Hocuspocus
  User->>API: Login with Origin and custom header
  API->>DB: Find normalized email
  API->>API: Check bcrypt
  API->>DB: Store hashed refresh token and expiry
  API-->>User: Set two HttpOnly cookies
  User->>API: Request room ticket with generation and grant
  API->>DB: Check active session and membership
  API-->>User: Return a short lived ticket
  User->>Hub: Present ticket in provider auth message
  Hub->>DB: Recheck session, room and role
  Hub-->>User: Grant read only or write access
  opt Access cookie expired
    User->>API: Refresh with scoped cookie
    API->>DB: Atomically replace refresh hash
    API-->>User: Replace both cookies
  end
```

## 3. Concurrent writes

```mermaid
sequenceDiagram
  participant A as Writer
  participant S as Room
  participant B as Collaborator
  participant D as PostgreSQL
  A->>S: Authenticate and exchange state vectors
  B->>S: Authenticate and exchange state vectors
  S-->>A: Missing structures and deletions
  S-->>B: Missing structures and deletions
  par Writers edit independently
    A->>S: Incremental update A
  and
    B->>S: Incremental update B
  end
  S->>D: Check authorization and append each new delta
  D-->>S: Commit journal transaction
  S-->>A: Remote delta and sync status
  S-->>B: Remote delta and sync status
  S->>D: Compact journal and state under document lock
  D-->>S: Commit
```

Yjs assigns identifiers to structures and tracks deletions. Operations can arrive twice or in different orders. Once replicas receive the same updates, the represented content converges. Semantic disagreements still require humans. A room uses the document UUID and generation. No Markdown or HTML round trip participates in live editing.

The server creates the first paragraph once. The browser waits for cached content or initial sync before mounting the editor. StarterKit local history is disabled. Tiptap Collaboration supplies undo and redo. Awareness is transient. The server replaces supplied identity with the account name and deterministic color and limits each connection to its first accepted awareness client. Presence counts distinct visible user IDs. Different tabs for one user can have separate carets.

## 4. Temporary offline editing

```mermaid
sequenceDiagram
  participant B as Browser
  participant I as IndexedDB
  participant API as Express
  participant Hub as Room
  B->>I: Open account, document, generation and grant key
  I-->>B: Apply cached Yjs updates
  B->>I: Append edits while disconnected
  B->>API: Revalidate metadata and request ticket
  alt Same authorization and generation
    API-->>B: Return ticket
    B->>Hub: Authenticate and exchange missing deltas
    Hub-->>B: Merge concurrent online edits
    B->>I: Persist merged replica
  else Access changed or version restored
    API-->>B: Reject old ticket request
    B->>B: Unmount stale replica and reload rights
  end
```

`useLive` owns the lifecycle. A read transaction on the updates store follows queued writes after a quiet interval. It incrementally advances a verifier from the last IndexedDB key and compares a Yjs snapshot with the current document to indicate local coverage of structure clocks and deletions. This additional read costs CPU and memory for large drafts. It cannot establish physical disk durability. The provider's sync and pending signals describe protocol progress. A client never reports a database commit. A new page load needs the web shell and an authenticated metadata request. No offline service worker is installed.

## 5. Sharing and enforcement

```mermaid
flowchart TD
  Request["Open document or submit change"] --> Session{"Valid session?"}
  Session -->|No| Deny["Reject or refresh"]
  Session -->|Yes| Owner{"Owner?"}
  Owner -->|Yes| Manage["Manage access and content"]
  Manage --> Invite["Create hashed email-bound invitation"]
  Invite --> Redeem{"Same registered email, unused and unexpired?"}
  Redeem -->|Yes| Member["Create membership and grant UUID"]
  Redeem -->|No| Deny
  Owner -->|No| Role{"Active member?"}
  Role -->|No| Hide["Resource unavailable"]
  Role -->|Editor| Edit["Edit, discuss and view versions"]
  Role -->|Viewer| Read["Read only room"]
  Manage --> Change["Rotate grant or remove member"]
  Change --> Drop["Close affected sockets"]
  Drop --> Request
```

Changing a role rotates the grant UUID. The room remains shared, but the browser opens a different local cache. A removed editor cannot reuse an old ticket after a later invitation. Names, roles and room IDs are never accepted solely on client assertion. Read-only is set before the Hocuspocus protocol processes sync messages.

## Recovery and durability

A named version folds committed journal entries into the current generation and copies the resulting bytes. Every 30 seconds a worker considers up to 50 dirty states whose previous automatic checkpoint is at least five minutes old. Conditional updates suppress duplicate claims. Automatic checkpoints use a null creator. Version and activity retention are unbounded in this release. Recoverable content combines a replaceable binary base with any pending updates for its generation.

An owner restores by acquiring the per-document barrier, marking active connections read-only and disconnecting them. The API requires expectedGeneration, locks the document row and folds outstanding edits inside a transaction. It conditionally advances the state generation, replaces its bytes, increments document metadata, adds a before-restore checkpoint and records activity. Old persistence jobs cannot match the new generation. The old Yjs update is loaded into a separate room. The barrier is released on failure as well as success. Clients fetch current metadata on reconnect, permission failure and periodically. Stale unsynced changes remain isolated in the old browser store. There is no automatic recovery UI for that store. Restoration covers document content, leaving titles, sharing, and discussions unchanged. Earlier comment generations show the original excerpt.

Incoming changes pass through the Hocuspocus beforeSync hook. Viewer writes cannot enter the journal. For new writable deltas the server locks the document, checks the current session, grant, role and generation, checks Yjs applicability against a separate in-memory replica, and appends bytes in a transaction. Successful completion lets Hocuspocus apply and acknowledge the edit. Each additional writer waits for that document lock. Already integrated updates need no duplicate entry.

After 450 ms of quiet or a maximum scheduling delay of 2 seconds, the store hook compacts journal rows into a complete binary state. Loading a room, duplicating, versioning and checking comment anchors also fold pending data. Compaction and journal deletion commit together. Generation checks fence old work. Every 30 seconds a non-overlapping maintenance pass considers up to 50 pending room generations for recovery and a separate batch for dirty checkpoints. The worker runs in the backend and may fall behind under load.

The browser distinguishes local coverage from protocol sync. Neither indicator guarantees backup, physical disk durability, successful restoration after a database outage, or persistence of unsent edits. A 15-second shutdown deadline bounds the attempt to drain socket queues and flush stores. The application still requires backups and recovery drills.

## Growth plan

Measure first. Track join failures, p95 sync time with an explicit echo, live sockets, heap per room, frame backlog, store duration, failed writes, Postgres connections and snapshot growth. Each new write checks authorization inside its transaction. Other frames use a short read check interval and in-process revocation. Measure lock waits and bound queue depth before scaling. Index title search with PostgreSQL trigram support when measurements warrant it.

At larger scale, separate the socket listeners into persistent workers and route room IDs by consistent hash. A coordinator needs fenced ownership or a transactional update log and a single compactor per generation. Redis can relay awareness, deltas, revocations and generation changes across nodes. Pub/sub alone cannot recover dropped messages. Persist ordered outbox entries, replay missed notifications and require fencing on snapshot writes. During restoration quiesce writers across nodes before committing. Place a WebSocket-capable load balancer in front, drain existing sockets during releases, distribute rate limits and bound worker queues. Benchmark with real document distributions. No throughput or concurrency guarantees have been measured.
