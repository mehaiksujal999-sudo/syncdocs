import { z } from 'zod'
import {
  db,
  summary,
  mutate,
  describe,
  access,
  createDocument,
  log,
  assertAllowed,
} from '../../../packages/database/src/index.ts'
import { title, record, page, ok, uuid } from '../../../packages/shared/models.ts'
import { route, empty } from './endpoint.ts'
import { jwtFor } from './session.ts'
import { fold } from '../../collaboration/src/persistence.ts'
import { barrier } from '../../collaboration/src/server.ts'
const D = '/documents/:id'
const filters = page.extend({
  q: z.string().max(140).default(''),
  sort: z.enum(['title', 'updatedAt', 'createdAt']).default('updatedAt'),
  view: z.enum(['all', 'recent', 'shared', 'starred', 'trash']).default('all'),
})
route(
  'get',
  '/documents',
  'List accessible documents in pages of 18',
  filters,
  z.object({ items: record.array(), more: z.boolean() }),
  async ({ input, user: { id: uid } }) => {
    const { view, q, sort, page } = input
    const mine = { ownerId: uid },
      shared = { members: { some: { userId: uid } } }
    const where = {
      title: { contains: q, mode: 'insensitive' as const },
      ...(view === 'trash'
        ? { ...mine, deletedAt: { not: null } }
        : {
            deletedAt: null,
            OR: view === 'shared' ? [shared] : [mine, shared],
            ...(view === 'starred' ? { favorites: { some: { userId: uid } } } : {}),
          }),
    }
    const include = summary(uid),
      skip = (page - 1) * 18
    const rows =
      view === 'recent'
        ? (
            await db.recent.findMany({
              where: { userId: uid, document: where },
              include: { document: { include } },
              orderBy: [{ lastOpenedAt: 'desc' }, { documentId: 'asc' }],
              skip,
              take: 19,
            })
          ).map((r) => r.document)
        : await db.document.findMany({
            where,
            include,
            orderBy: [{ [sort]: sort === 'title' ? 'asc' : 'desc' }, { id: 'asc' }],
            skip,
            take: 19,
          })
    return { items: rows.slice(0, 18).map((d) => describe(d, uid)), more: rows.length > 18 }
  },
)
route(
  'post',
  '/documents',
  'Create a private document',
  z.object({ title: title.default('Untitled document') }),
  record,
  async ({ input, user }) => createDocument(user.id, input.title),
  { status: 201 },
)
route('get', D, 'Read document metadata', empty, record, async ({ p, user }) => access(p.id, user.id))
route('post', D + '/open', 'Record recent visit', empty, ok, async ({ p, user }) => {
  return mutate(p.id, user.id, 'read', async (tx) => {
    const key = { documentId: p.id, userId: user.id }
    await tx.recent.upsert({
      where: { documentId_userId: key },
      create: key,
      update: { lastOpenedAt: new Date() },
    })
    return { ok: true }
  })
})
route(
  'post',
  D + '/ticket',
  'Issue short-lived room ticket',
  z.object({ generation: z.number().int(), grant: uuid }),
  z.object({ token: z.string() }),
  async ({ p, user, sid, input }) => {
    const d = await access(p.id, user.id)
    assertAllowed(
      d.generation === input.generation && d.grant === input.grant,
      409,
      'Refresh the document to continue.',
    )
    return { token: jwtFor({ sid, doc: p.id, ...input }, 'collab') }
  },
)
route('patch', D, 'Rename document', z.object({ title }), record, async ({ p, user, input }) =>
  mutate(p.id, user.id, 'edit', async (tx) => {
    const row = await tx.document.update({ where: { id: p.id }, data: input, include: summary(user.id) })
    await log(tx, p.id, user.id, 'renamed the document')
    return describe(row, user.id)
  }),
)
route(
  'post',
  D + '/duplicate',
  'Copy current content to a private document',
  empty,
  record,
  async ({ p, user }) => {
    const source = await mutate(p.id, user.id, 'edit', async (tx, d) => ({
      title: d.title,
      bytes: await fold(tx, d),
    }))
    return createDocument(user.id, ('Copy of ' + source.title).slice(0, 140), source.bytes)
  },
  { status: 201 },
)
for (const [method, suffix] of [
  ['delete', ''],
  ['post', '/restore'],
  ['delete', '/permanent'],
] as const) {
  route(
    method,
    D + suffix,
    suffix === '/restore'
      ? 'Recover from trash'
      : suffix
        ? 'Permanently delete from trash'
        : 'Move to trash',
    empty,
    ok,
    async ({ p, user }) => {
      await access(p.id, user.id, suffix ? 'trash' : 'own')
      return barrier(p.id, async () =>
        mutate(p.id, user.id, suffix ? 'trash' : 'own', async (tx) => {
          if (suffix === '/permanent')
            await tx.document.delete({ where: { id: p.id, ownerId: user.id, deletedAt: { not: null } } })
          else {
            await tx.document.update({
              where: { id: p.id },
              data: { deletedAt: suffix ? null : new Date() },
            })
            if (!suffix)
              await tx.invitation.deleteMany({ where: { documentId: p.id, acceptedAt: null } })
            await log(tx, p.id, user.id, suffix ? 'restored from trash' : 'moved to trash')
          }
          return { ok: true }
        }),
      )
    },
  )
}
for (const method of ['post', 'delete'] as const)
  route(
    method,
    D + '/favorite',
    method === 'post' ? 'Star document' : 'Unstar document',
    empty,
    ok,
    async ({ p, user }) => {
      return mutate(p.id, user.id, 'read', async (tx) => {
        const key = { userId: user.id, documentId: p.id }
        if (method === 'post')
          await tx.favorite.upsert({ where: { documentId_userId: key }, create: key, update: {} })
        else await tx.favorite.deleteMany({ where: key })
        return { ok: true }
      })
    },
  )
