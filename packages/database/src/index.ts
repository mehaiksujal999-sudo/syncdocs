import { PrismaClient, type Prisma } from '@prisma/client'
import { canEdit } from '../../shared/models.ts'
import * as Y from 'yjs'
export const db = new PrismaClient()
export type Tx = Prisma.TransactionClient
export const personFields = { id: true, name: true } as const
export const userFields = { ...personFields, email: true } as const
export const summary = (userId: string) =>
  ({
    owner: { select: personFields },
    members: { where: { userId }, select: { role: true, grant: true } },
    favorites: { where: { userId } },
    _count: { select: { members: true } },
  }) as const
export type Row = Prisma.DocumentGetPayload<{ include: ReturnType<typeof summary> }>
export class Failure extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}
export function assertAllowed(
  value: unknown,
  status = 403,
  message = 'You don’t have permission for this action.',
): asserts value {
  if (!value) throw new Failure(status, message)
}
export function describe(d: Row, uid: string) {
  const { members, favorites, _count, ownerId, ...other } = d
  const mine = ownerId === uid
  assertAllowed(mine || members[0], 404, 'Document unavailable.')
  return {
    ...other,
    role: mine ? ('OWNER' as const) : members[0].role,
    grant: mine ? ownerId : members[0].grant,
    favorite: !!favorites.length,
    shared: _count.members > 0,
  }
}
export async function access(
  id: string,
  uid: string,
  mode: 'read' | 'edit' | 'own' | 'trash' = 'read',
  tx: Tx = db,
) {
  const row = await tx.document.findUnique({ where: { id }, include: summary(uid) })
  assertAllowed(row && !!row.deletedAt === (mode === 'trash'), 404, 'Document unavailable.')
  const doc = describe(row, uid)
  if (mode === 'own' || mode === 'trash') assertAllowed(doc.role === 'OWNER')
  if (mode === 'edit') assertAllowed(canEdit(doc.role))
  return doc
}
export function log(tx: Tx, documentId: string, userId: string | null, action: string) {
  return tx.activity.create({ data: { documentId, userId, action } })
}
export function initial(blocks: [string, string][] = [['paragraph', '']]) {
  const doc = new Y.Doc()
  const fragment = doc.getXmlFragment('default')
  for (const [tag, text] of blocks) {
    const block = new Y.XmlElement(tag)
    if (tag === 'heading') block.setAttribute('level', '2')
    if (text) block.insert(0, [new Y.XmlText(text)])
    fragment.push([block])
  }
  const bytes = Y.encodeStateAsUpdate(doc)
  doc.destroy()
  return new Uint8Array(bytes)
}
export async function createDocument(ownerId: string, title: string, bytes = initial()) {
  return db.$transaction(async (tx) => {
    const row = await tx.document.create({
      data: { ownerId, title, state: { create: { generation: 1, binaryState: bytes } } },
      include: summary(ownerId),
    })
    await log(tx, row.id, ownerId, 'created the document')
    return describe(row, ownerId)
  })
}

// Shared lock order: Document first, then its state, membership or child rows.
// Recheck permissions *after* waiting, inside the transaction that writes.
export async function lockDocument(tx: Tx, id: string) {
  const rows = await tx.$queryRaw<
    { id: string }[]
  >`SELECT id FROM "Document" WHERE id=${id}::uuid FOR UPDATE`
  return rows.length === 1
}
export function mutate<T>(
  id: string,
  uid: string,
  mode: Parameters<typeof access>[2],
  fn: (tx: Tx, d: Awaited<ReturnType<typeof access>>) => Promise<T>,
) {
  return db.$transaction(async (tx) => {
    assertAllowed(await lockDocument(tx, id), 404, 'Document unavailable.')
    return fn(tx, await access(id, uid, mode, tx))
  })
}
