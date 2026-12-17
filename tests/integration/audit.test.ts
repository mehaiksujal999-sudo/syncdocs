import { afterAll, expect, it } from 'vitest'
import request from 'supertest'
import { randomUUID } from 'node:crypto'
import * as Y from 'yjs'
import { db, initial, lockDocument, mutate } from '../../packages/database/src/index.ts'
import { app } from '../../apps/api/src/app.ts'
import { env } from '../../apps/api/src/config.ts'
import { startSession, hash, random } from '../../apps/api/src/session.ts'
import { journal, checkpoint, compact, loadState } from '../../apps/collaboration/src/persistence.ts'

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { promise, resolve }
}
const tag = randomUUID() + '@syncdocs.test'
const api = '/api/v1'
function agent() {
  return request.agent(app).set('Origin', env.APP_ORIGIN).set('X-SyncDocs', '1')
}
async function create(name: string) {
  const http = agent(),
    email = name.toLowerCase() + tag
  const response = await http
    .post(api + '/auth/register')
    .send({ email, name, password: 'audit-only-test!' })
    .expect(201)
  const cookies = response.headers['set-cookie'] as unknown as string[]
  const user = await db.user.findUniqueOrThrow({ where: { email } })
  return { http, user, cookies }
}
afterAll(async () => {
  await db.document.deleteMany({ where: { owner: { email: { endsWith: tag } } } })
  await db.user.deleteMany({ where: { email: { endsWith: tag } } })
  await db.$disconnect()
})
it('runs against an isolated schema even when the application URL is supplied', async () => {
  const rows = await db.$queryRaw<{ name: string }[]>`select current_schema()::text as name`
  expect(rows[0].name).toBe('syncdocs_test')
})
it('revokes the session on logout even when the refresh cookie is absent', async () => {
  const { cookies } = await create('Logout')
  const access = cookies.find((c) => c.startsWith('sd_access='))!.split(';')[0]
  await agent()
    .post(api + '/auth/logout')
    .set('Cookie', access)
    .expect(200)
  await agent()
    .get(api + '/auth/me')
    .set('Cookie', access)
    .expect(401)
})
it('cannot open a session using credentials verified before a password change', async () => {
  const { user, http } = await create('Change')
  await http
    .post(api + '/auth/change-password')
    .send({ currentPassword: 'audit-only-test!', password: 'new-password-42' })
    .expect(200)
  await expect(
    startSession(user.id, user.passwordHash, hash(random()), new Date(Date.now() + 60000)),
  ).rejects.toMatchObject({ status: 401 })
  expect(await db.session.count({ where: { userId: user.id, revokedAt: null } })).toBe(0)
})
it('rejects a request from a stale account tab before mutating data', async () => {
  const { http, user } = await create('Mismatch')
  const r = await http
    .post(api + '/documents')
    .set('X-SyncDocs-User', randomUUID())
    .send({ title: 'Changed' })
    .expect(409)
  expect(r.headers['x-account-changed']).toBe('1')
  expect(await db.document.count({ where: { ownerId: user.id } })).toBe(0)
})
it('serializes invitations, handles cancellation and invalidates outstanding links on trash', async () => {
  const owner = await create('Host'),
    peer = await create('Guest')
  const id = (
    await owner.http
      .post(api + '/documents')
      .send({})
      .expect(201)
  ).body.data.id
  const url = api + '/documents/' + id
  const invite = () =>
    owner.http
      .post(url + '/invitations')
      .send({ email: peer.user.email, role: 'EDITOR' })
      .expect(201)
  await Promise.all([invite(), invite()])
  const pending = (await owner.http.get(url + '/invitations').expect(200)).body.data
  expect(pending).toHaveLength(1)
  expect(pending[0]).not.toHaveProperty('tokenHash')
  await peer.http.delete(url + '/invitations/' + pending[0].id).expect(404)
  await owner.http.delete(url + '/invitations/' + pending[0].id).expect(200)
  const token = (await invite()).body.data.token
  await owner.http.delete(url).expect(200)
  await owner.http.post(url + '/restore').expect(200)
  await peer.http
    .post(api + '/invitations/accept')
    .send({ token })
    .expect(403)
})
it('checks the role again after waiting for a document lock', async () => {
  const owner = await create('Policy'),
    peer = await create('Writer')
  const doc = await db.document.create({
    data: {
      title: 'Protected',
      ownerId: owner.user.id,
      state: { create: { binaryState: initial(), generation: 1 } },
      members: { create: { userId: peer.user.id, role: 'EDITOR' } },
    },
  })
  const started = deferred()
  const release = deferred()
  const change = db.$transaction(async (tx) => {
    await lockDocument(tx, doc.id)
    await tx.member.updateMany({ where: { documentId: doc.id }, data: { role: 'VIEWER' } })
    started.resolve()
    await release.promise
  })
  await started.promise
  const write = mutate(doc.id, peer.user.id, 'edit', async (tx) =>
    tx.document.update({ where: { id: doc.id }, data: { title: 'Late' } }),
  )
  release.resolve()
  await change
  await expect(write).rejects.toMatchObject({ status: 403 })
  expect((await db.document.findUniqueOrThrow({ where: { id: doc.id } })).title).toBe('Protected')
})
it('folds accepted updates exactly once and keeps stale generation out of the replacement', async () => {
  const { user } = await create('History')
  const sid = (await db.session.findFirstOrThrow({ where: { userId: user.id } })).id
  const bytes = initial()
  const doc = await db.document.create({
    data: {
      ownerId: user.id,
      title: 'Recovery',
      state: { create: { generation: 1, binaryState: bytes } },
    },
  })
  const peer = { uid: user.id, sid, grant: user.id, doc: doc.id, generation: 1 }
  const live = new Y.Doc(),
    other = new Y.Doc()
  Y.applyUpdate(live, bytes)
  Y.applyUpdate(other, bytes)
  other.getText('test').insert(0, 'replayed')
  const delta = Y.encodeStateAsUpdate(other, Y.encodeStateVector(live))
  await journal(peer, live, delta)
  expect(await db.documentUpdate.count({ where: { documentId: doc.id } })).toBe(1)
  const recovered = new Y.Doc()
  Y.applyUpdate(recovered, await loadState({ id: doc.id, generation: 1 }))
  expect(recovered.getText('test').toString()).toBe('replayed')
  await journal(peer, recovered, delta)
  expect(await db.documentUpdate.count({ where: { documentId: doc.id } })).toBe(0)
  await db.document.update({
    where: { id: doc.id },
    data: { generation: 2, state: { update: { generation: 2, binaryState: bytes, dirty: false } } },
  })
  await expect(journal(peer, live, delta)).rejects.toMatchObject({ status: 403 })
  await compact({ id: doc.id, generation: 1 })
  expect(await loadState({ id: doc.id, generation: 2 })).toEqual(bytes)
  for (const d of [recovered, live, other]) d.destroy()
})
it('concurrent checkpoint workers claim one changed state and skip clean states', async () => {
  const { user } = await create('Periodic')
  const doc = await db.document.create({
    data: {
      ownerId: user.id,
      title: 'Draft',
      state: {
        create: { generation: 1, binaryState: initial(), dirty: true, checkpointAt: new Date(0) },
      },
    },
  })
  await Promise.all([checkpoint(), checkpoint()])
  await checkpoint(new Date(Date.now() + 3600000))
  expect(await db.version.count({ where: { documentId: doc.id } })).toBe(1)
})
