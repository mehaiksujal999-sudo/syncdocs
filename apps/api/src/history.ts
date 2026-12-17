import { z } from 'zod'
import {
  db,
  access,
  mutate,
  assertAllowed,
  log,
  personFields,
} from '../../../packages/database/src/index.ts'
import { activity, version, page, ok } from '../../../packages/shared/models.ts'
import { route, empty } from './endpoint.ts'
import { fold } from '../../collaboration/src/persistence.ts'
import { barrier } from '../../collaboration/src/server.ts'
const D = '/documents/:id',
  V = D + '/versions'
const select = {
  id: true,
  generation: true,
  versionName: true,
  createdAt: true,
  creator: { select: personFields },
} as const
route(
  'get',
  D + '/activity',
  'Read 30 activity events per page',
  page,
  activity.array(),
  async ({ user, p, input }) => {
    await access(p.id, user.id)
    return db.activity.findMany({
      where: { documentId: p.id },
      include: { user: { select: personFields } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (input.page - 1) * 30,
      take: 30,
    })
  },
)
route('get', V, 'List 30 versions per page', page, version.array(), async ({ user, p, input }) => {
  await access(p.id, user.id, 'edit')
  return db.version.findMany({
    where: { documentId: p.id },
    select,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    skip: (input.page - 1) * 30,
    take: 30,
  })
})
route(
  'post',
  V,
  'Capture named checkpoint',
  z.object({ versionName: z.string().trim().min(1).max(100) }),
  version,
  async ({ p, user, input }) => {
    return mutate(p.id, user.id, 'own', async (tx, d) => {
      const binarySnapshot = await fold(tx, d)
      const v = await tx.version.create({
        data: {
          documentId: p.id,
          createdBy: user.id,
          versionName: input.versionName,
          generation: d.generation,
          binarySnapshot,
        },
        select,
      })
      await log(tx, p.id, user.id, 'saved a named version')
      return v
    })
  },
  { status: 201 },
)
route(
  'get',
  V + '/:versionId',
  'Read a base64 encoded Yjs snapshot',
  empty,
  version.extend({ snapshot: z.string() }),
  async ({ user, p }) => {
    await access(p.id, user.id, 'edit')
    const v = await db.version.findUniqueOrThrow({
      where: { documentId: p.id, id: p.versionId },
      select: { ...select, binarySnapshot: true },
    })
    return { ...v, snapshot: Buffer.from(v.binarySnapshot).toString('base64') }
  },
)
route(
  'post',
  V + '/:versionId/restore',
  'Preserve current state and switch generations',
  z.object({ expectedGeneration: z.number().int().positive() }),
  ok,
  async ({ p, user, input }) => {
    const original = await access(p.id, user.id, 'own')
    assertAllowed(
      original.generation === input.expectedGeneration,
      409,
      'This draft was restored elsewhere. Refresh before restoring again.',
    )
    return barrier(p.id, async () => {
      return mutate(p.id, user.id, 'own', async (tx, doc) => {
        assertAllowed(
          doc.generation === original.generation,
          409,
          'Already restored. Refresh the document.',
        )
        const v = await tx.version.findUniqueOrThrow({ where: { id: p.versionId, documentId: p.id } })
        const binarySnapshot = await fold(tx, doc)
        const generation = doc.generation + 1
        const updated = await tx.documentState.updateMany({
          where: { documentId: p.id, generation: doc.generation },
          data: { binaryState: v.binarySnapshot, generation, checkpointAt: new Date(), dirty: false },
        })
        assertAllowed(updated.count === 1, 409, 'Already restored. Refresh the document.')
        await tx.document.update({
          where: { id: p.id, generation: doc.generation, deletedAt: null },
          data: { generation },
        })
        await tx.version.create({
          data: {
            documentId: p.id,
            binarySnapshot,
            generation: doc.generation,
            createdBy: user.id,
            versionName: 'Before restore',
          },
        })
        await log(tx, p.id, user.id, 'restored an earlier version')
        return { ok: true }
      })
    })
  },
)
