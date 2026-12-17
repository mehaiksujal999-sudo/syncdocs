# Relational model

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

[Prisma schema](../packages/database/prisma/schema.prisma) · [Initial SQL](../packages/database/prisma/migrations/202612160001_init/migration.sql) · [Journal migration](../packages/database/prisma/migrations/202612160002_durable_updates/migration.sql)

| Record | Key and purpose | Integrity decision |
|---|---|---|
| User | UUID, unique normalized email, bcrypt hash, name, nullable avatar URL | Initials are derived. Removing an owner requires handling owned documents first. |
| Session | UUID and unique SHA-256 digest | Revocation and expiration checked against the row. Index on user and revocation. |
| Document | UUID, owner, title, generation, timestamps | Owner is a single foreign key. The member enum only needs EDITOR and VIEWER. Deleted rows stay in trash until explicit permanent removal. |
| Member | UUID, unique document/user, grant UUID | Role changes rotate grant. User index supports shared lists. |
| Invitation | UUID, invited email, unique token digest, role, creator, expiry and acceptance | Acceptance and membership insertion share a transaction. Reinvitation replaces pending links for that email. |
| DocumentState | Document UUID doubles as primary and foreign key | bytea contains a full Yjs update. Generation guards writes. checkpointAt tracks automatic capture. An indexed dirty flag selects states requiring a checkpoint. |
| DocumentUpdate | Sequential bigint ID, document UUID, generation and binary update | The second migration introduces the recoverable journal. It is compacted and deleted under the document transaction lock. |
| Version | UUID, generation, snapshot bytes, name, optional creator | A version is recoverable without a chain of previous diffs. |
| Comment | UUID, document, author, quote, start and end anchors, generation | Base64 Yjs relative positions survive changes before a selection. resolvedAt is nullable. |
| Reply | UUID, thread, author, text, timestamps | Thread deletion cascades to replies. |
| Favorite and Recent | Composite document/user keys | One row per user per document. Recency uses lastOpenedAt. |
| Activity | UUID, document, optional actor, action, optional JSON metadata | Actions omit raw content and secrets. An automatic event can have a null actor. |

Document deletion cascades through state, members, invitations, versions, comments, favorites, recents and activity. The trash action is recorded while the row exists. Permanent removal erases its history too. This log is a product feature and unsuitable for compliance auditing. UI and service invariants keep one state per document, disallow inviting the owner and check access to trashed items. Raw SQL edits could violate those invariants.

The schema has compound indexes for document lists, chronological versions, comments, replies and activity. Recent and favorite lookups start with user ID. Pagination uses offsets with bounded page sizes. Concurrent changes can shift items between pages. A future cursor can use time and ID. Substring search can need a scan.

Run `npm run db:generate` after schema changes. Use `npx prisma migrate dev --schema packages/database/prisma/schema.prisma --name describe_change` only on a personal development database with shadow database privileges. Review SQL and commit new migration directories. Use `npm run db:migrate` to deploy checked-in migrations. Back up before destructive schema changes. The demo seed is opt-in for local development and skips existing titles.
