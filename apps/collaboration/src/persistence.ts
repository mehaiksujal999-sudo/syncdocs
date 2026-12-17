import * as Y from 'yjs'
import { assertAllowed, db, lockDocument, log, type Tx } from '../../../packages/database/src/index.ts'

type Generation = { id: string; generation: number }
type Writer = {
  sid: string
  uid: string
  doc: string
  grant: string
  generation: number
  closed?: boolean
}

// The admission hook runs before Hocuspocus applies and acknowledges a write.
// A room shadow validates the binary operation without exposing uncommitted edits.
// Weak keys keep unloaded rooms collectible, including during failed admissions.
const shadows = new WeakMap<Y.Doc, Y.Doc>()

export async function journal(peer: Writer, live: Y.Doc, bytes: Uint8Array) {
  const { doc: id, generation, uid, sid, grant } = peer
  const binaryUpdate = new Uint8Array(bytes)
  // Decoding is independent of the room. Reject malformed packets before taking a row lock.
  Y.decodeUpdate(binaryUpdate)
  if (Y.snapshotContainsUpdate(Y.snapshot(live), binaryUpdate)) return
  await db
    .$transaction(async (tx) => {
      assertAllowed(await lockDocument(tx, id), 404)
      // A single projection avoids fetching collaborator, dashboard and profile data on each edit.
      const allowed = await tx.$queryRaw<{ id: string }[]>`
   SELECT d.id FROM "Document" d
   JOIN "Session" s ON s.id=${sid}::uuid AND s."userId"=${uid}::uuid
   LEFT JOIN "Member" m ON m."documentId"=d.id AND m."userId"=s."userId"
   WHERE d.id=${id}::uuid AND d.generation=${generation} AND d."deletedAt" IS NULL
    AND s."expiresAt">(clock_timestamp() AT TIME ZONE 'UTC') AND s."revokedAt" IS NULL
    AND ((d."ownerId"=s."userId" AND d."ownerId"=${grant}::uuid)
      OR (m."grant"=${grant}::uuid AND m.role='EDITOR'))
   FOR SHARE OF s`
      assertAllowed(allowed.length === 1 && !peer.closed)
      let shadow = shadows.get(live)
      if (!shadow) {
        shadow = new Y.Doc()
        Y.applyUpdate(shadow, Y.encodeStateAsUpdate(live))
        shadows.set(live, shadow)
      }
      Y.applyUpdate(shadow, binaryUpdate)
      await tx.documentUpdate.create({
        data: { documentId: id, generation, binaryUpdate },
        select: { id: true },
      })
    })
    .catch((err) => {
      shadows.get(live)?.destroy()
      shadows.delete(live)
      throw err
    })
}

// Caller holds the document row lock. Journal inserts, compaction and restore
// use that same lock, so an append cannot race the delete of folded rows.
export async function fold(tx: Tx, doc: Generation) {
  const where = { documentId: doc.id, generation: doc.generation }
  const state = await tx.documentState.findUniqueOrThrow({ where })
  const rows = await tx.documentUpdate.findMany({
    where,
    orderBy: { id: 'asc' },
    select: { binaryUpdate: true },
  })
  if (!rows.length) return new Uint8Array(state.binaryState)
  const merged = new Y.Doc()
  try {
    Y.applyUpdate(merged, state.binaryState)
    for (const row of rows) Y.applyUpdate(merged, row.binaryUpdate)
    const binaryState = new Uint8Array(Y.encodeStateAsUpdate(merged))
    await tx.documentState.update({
      where,
      data: { binaryState, dirty: true },
      select: { documentId: true },
    })
    await tx.documentUpdate.deleteMany({ where })
    await tx.document.update({
      where: { id: doc.id, generation: doc.generation },
      data: { updatedAt: new Date() },
    })
    return binaryState
  } finally {
    merged.destroy()
  }
}

export async function compact(doc: Generation) {
  return db.$transaction(async (tx) => {
    if (!(await lockDocument(tx, doc.id))) return
    const where = { documentId: doc.id, generation: doc.generation }
    if (!(await tx.documentUpdate.findFirst({ where, select: { id: true } }))) return
    if (!(await tx.documentState.findUnique({ where, select: { generation: true } }))) return
    await fold(tx, doc)
  })
}

export async function loadState(doc: Generation) {
  return db.$transaction(async (tx) => {
    assertAllowed(await lockDocument(tx, doc.id), 404)
    assertAllowed(
      await tx.document.findUnique({ where: { ...doc, deletedAt: null }, select: { id: true } }),
      404,
    )
    return fold(tx, doc)
  })
}
export async function checkpoint(now = new Date()) {
  // Recover orphaned journals even if the room is never reopened after a crash.
  const pending = await db.documentUpdate.groupBy({
    by: ['documentId', 'generation'],
    orderBy: { _min: { id: 'asc' } },
    take: 50,
  })
  for (const p of pending) await compact({ id: p.documentId, generation: p.generation })
  const due = new Date(now.getTime() - 5 * 60000)
  const states = await db.documentState.findMany({
    where: { dirty: true, checkpointAt: { lte: due }, document: { deletedAt: null } },
    orderBy: [{ checkpointAt: 'asc' }, { documentId: 'asc' }],
    select: { documentId: true, generation: true, checkpointAt: true },
    take: 50,
  })
  for (const s of states)
    await db.$transaction(async (tx) => {
      if (!(await lockDocument(tx, s.documentId))) return
      const hit = await tx.documentState.updateMany({
        where: { ...s, dirty: true, document: { deletedAt: null } },
        data: { checkpointAt: now, dirty: false },
      })
      if (!hit.count) return
      const { binaryState } = await tx.documentState.findUniqueOrThrow({
        where: { documentId: s.documentId },
      })
      await tx.version.create({
        data: {
          documentId: s.documentId,
          generation: s.generation,
          binarySnapshot: binaryState,
          versionName: 'Automatic checkpoint',
        },
        select: { id: true },
      })
      await log(tx, s.documentId, null, 'created an automatic checkpoint')
    })
}
