import { z } from 'zod'
import * as Y from 'yjs'
import { db, access, assertAllowed, personFields, mutate } from '../../../packages/database/src/index.ts'
import { thread, reply, bodyText, ok, page } from '../../../packages/shared/models.ts'
import { fold } from '../../collaboration/src/persistence.ts'
import { route, empty } from './endpoint.ts'
const author = { select: personFields }
const include = { author, replies: { include: { author }, orderBy: { createdAt: 'asc' as const } } }
const D = '/documents/:id/comments',
  C = '/comments/:id'
const text = z.object({ content: bodyText })
export const anchor = z
  .string()
  .base64()
  .max(1024)
  .refine((value) => {
    try {
      const bytes = Buffer.from(value, 'base64')
      return bytes.equals(Y.encodeRelativePosition(Y.decodeRelativePosition(bytes)))
    } catch {
      return false
    }
  }, 'Invalid selection')
route(
  'get',
  D,
  'Read 30 discussion threads with replies per page',
  page,
  thread.array(),
  async ({ user, p, input }) => {
    await access(p.id, user.id)
    return db.comment.findMany({
      where: { documentId: p.id },
      include,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (input.page - 1) * 30,
      take: 30,
    })
  },
)
route(
  'post',
  D,
  'Start a thread with two base64 Yjs relative positions',
  text.extend({
    generation: z.number().int(),
    startAnchor: anchor,
    endAnchor: anchor,
    quote: z.string().min(1).max(300),
  }),
  thread,
  async ({ p, user, input }) => {
    return mutate(p.id, user.id, 'edit', async (tx, d) => {
      assertAllowed(d.generation === input.generation, 409, 'Select text again.')
      const y = new Y.Doc()
      try {
        const fragment = y.getXmlFragment('default')
        Y.applyUpdate(y, await fold(tx, d))
        const locate = (v: string) =>
          Y.createAbsolutePositionFromRelativePosition(
            Y.decodeRelativePosition(Buffer.from(v, 'base64')),
            y,
          )
        const a = locate(input.startAnchor),
          b = locate(input.endAnchor)
        const attached = (v: Y.AbsolutePosition) => {
          let t = v.type
          while (t.parent) t = t.parent
          return t === fragment
        }
        assertAllowed(
          a && b && attached(a) && attached(b) && (a.type !== b.type || a.index < b.index),
          409,
          'Selection unavailable. Sync and select text again.',
        )
      } finally {
        y.destroy()
      }
      return tx.comment.create({ data: { ...input, authorId: user.id, documentId: p.id }, include })
    })
  },
  { status: 201 },
)
// Resolve the parent first, then refetch and authorize inside the document lock.
async function parent(id: string) {
  return (await db.comment.findUniqueOrThrow({ where: { id }, select: { documentId: true } })).documentId
}
route(
  'post',
  C + '/replies',
  'Reply to a thread',
  text,
  reply,
  async ({ user, p, input }) =>
    mutate(await parent(p.id), user.id, 'edit', async (tx) => {
      const comment = await tx.comment.findUniqueOrThrow({ where: { id: p.id } })
      assertAllowed(!comment.resolvedAt, 409, 'Reopen the thread first.')
      return tx.reply.create({
        data: { ...input, commentId: p.id, authorId: user.id },
        include: { author },
      })
    }),
  { status: 201 },
)
for (const action of ['resolve', 'reopen'])
  route('post', C + '/' + action, action + ' thread', empty, ok, async ({ user, p }) =>
    mutate(await parent(p.id), user.id, 'edit', async (tx) => {
      await tx.comment.update({
        where: { id: p.id },
        data: { resolvedAt: action === 'resolve' ? new Date() : null },
      })
      return { ok: true }
    }),
  )
export function mayChange(own: boolean, owner: boolean, deleting: boolean) {
  return own || (owner && deleting)
}
for (const isReply of [true, false])
  for (const method of ['delete', 'patch'] as const) {
    route(
      method,
      isReply ? '/replies/:id' : C,
      method + ' ' + (isReply ? 'reply' : 'comment'),
      method === 'patch' ? text : empty,
      ok,
      async ({ user, p, input }) => {
        const where = { id: p.id }
        const r = isReply ? await db.reply.findUniqueOrThrow({ where }) : null
        const commentId = r?.commentId ?? p.id
        return mutate(await parent(commentId), user.id, 'edit', async (tx, doc) => {
          const comment = await tx.comment.findUniqueOrThrow({ where: { id: commentId } })
          assertAllowed(
            mayChange((r ?? comment).authorId === user.id, doc.role === 'OWNER', method === 'delete'),
          )
          if (method === 'delete') {
            if (r) await tx.reply.delete({ where })
            else await tx.comment.delete({ where })
          } else {
            const data = text.parse(input)
            if (r) await tx.reply.update({ where, data })
            else await tx.comment.update({ where, data })
          }
          return { ok: true }
        })
      },
    )
  }
