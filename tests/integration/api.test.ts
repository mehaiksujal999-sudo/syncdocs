import request from 'supertest'
import { expect, it, afterAll } from 'vitest'
import { randomUUID } from 'node:crypto'
import { app } from '../../apps/api/src/app.ts'
import { env } from '../../apps/api/src/config.ts'
import { db, initial } from '../../packages/database/src/index.ts'
import { checkpoint } from '../../apps/collaboration/src/server.ts'
import * as Y from 'yjs'
const suffix = randomUUID() + '@syncdocs.test'
const base = '/api/v1'
const agent = () => request.agent(app).set('Origin', env.APP_ORIGIN).set('X-SyncDocs', '1')
const a = agent(),
  b = agent(),
  c = agent()
const credentials = (name: string) => ({ name, email: name + suffix, password: 'sample-strong-123' })
afterAll(async () => {
  await db.document.deleteMany({ where: { owner: { email: { endsWith: suffix } } } })
  await db.user.deleteMany({ where: { email: { endsWith: suffix } } })
  await db.$disconnect()
})
it('rejects missing sessions and cross-origin mutations', async () => {
  await request(app)
    .get(base + '/documents')
    .expect(401)
  await request(app)
    .post(base + '/documents')
    .set('Origin', 'https://untrusted.invalid')
    .set('X-SyncDocs', '1')
    .expect(403)
  await request(app)
    .get(base + '/ready')
    .expect(200)
})
it('rotates refresh tokens, revokes sessions and checks password changes', async () => {
  const account = credentials('auth')
  const res = await a
    .post(base + '/auth/register')
    .send(account)
    .expect(201)
  expect(res.body.data.passwordHash).toBeUndefined()
  await c
    .post(base + '/auth/register')
    .send(account)
    .expect(409)
  await b
    .post(base + '/auth/login')
    .send({ ...account, password: 'incorrect' })
    .expect(401)
  const first = (res.headers['set-cookie'] as unknown as string[])
    .find((x) => x.startsWith('sd_refresh='))!
    .split(';')[0]
  await a.post(base + '/auth/refresh').expect(200)
  await agent()
    .post(base + '/auth/refresh')
    .set('Cookie', first)
    .expect(401)
  await a
    .patch(base + '/auth/profile')
    .send({ name: 'Renamed' })
    .expect(200)
  await a.post(base + '/auth/logout').expect(200)
  await a.get(base + '/auth/me').expect(401)
  await a
    .post(base + '/auth/login')
    .send(account)
    .expect(200)
  await a
    .post(base + '/auth/change-password')
    .send({ currentPassword: account.password, password: 'next-password123' })
    .expect(200)
  await a.post(base + '/auth/refresh').expect(401)
})
it('checks the full document, membership, discussion, recovery and trash lifecycle', async () => {
  const [owner, editor] = await Promise.all([
    a
      .post(base + '/auth/register')
      .send(credentials('owner'))
      .expect(201),
    b
      .post(base + '/auth/register')
      .send(credentials('editor'))
      .expect(201),
    c
      .post(base + '/auth/register')
      .send(credentials('other'))
      .expect(201),
  ])
  const list = base + '/documents'
  const { id } = (await a.post(list).send({ title: 'Alpha' }).expect(201)).body.data
  const path = list + '/' + id
  expect((await a.get(path)).body.data.owner.id).toBe(owner.body.data.id)
  await c.get(path).expect(404)
  await c
    .post(path + '/ticket')
    .send({ generation: 1, grant: owner.body.data.id })
    .expect(404)
  await a.patch(path).send({ title: 'Beta' }).expect(200)
  await a.post(path + '/favorite').expect(200)
  expect((await a.get(list + '?view=starred&q=Beta')).body.data.items).toHaveLength(1)
  await a.delete(path + '/favorite').expect(200)
  await a.post(path + '/duplicate').expect(201)
  const invite = (
    await a
      .post(path + '/invitations')
      .send({ email: editor.body.data.email, role: 'VIEWER' })
      .expect(201)
  ).body.data
  await c
    .post(base + '/invitations/accept')
    .send(invite)
    .expect(403)
  await b
    .post(base + '/invitations/accept')
    .send(invite)
    .expect(200)
  await b
    .post(base + '/invitations/accept')
    .send(invite)
    .expect(403)
  const before = (await b.get(path)).body.data
  await b.patch(path).send({ title: 'viewer' }).expect(403)
  await b.get(path + '/versions').expect(403)
  const member = path + '/members/' + editor.body.data.id
  await a.patch(member).send({ role: 'EDITOR' }).expect(200)
  await b
    .post(path + '/ticket')
    .send(before)
    .expect(409)
  await b.delete(path).expect(403)
  const bytes = initial([['paragraph', 'start']])
  await db.documentState.update({ where: { documentId: id }, data: { binaryState: bytes } })
  const y = new Y.Doc()
  Y.applyUpdate(y, bytes)
  const node = (y.getXmlFragment('default').get(0) as Y.XmlElement).get(0) as Y.XmlText
  const pos = (i: number) =>
    Buffer.from(Y.encodeRelativePosition(Y.createRelativePositionFromTypeIndex(node, i))).toString(
      'base64',
    )
  const comment = {
    quote: 'start',
    content: 'Question',
    startAnchor: pos(0),
    endAnchor: pos(5),
    generation: 1,
  }
  await b
    .post(path + '/comments')
    .send({ ...comment, endAnchor: pos(0) })
    .expect(409)
  await b
    .post(path + '/comments')
    .send({ ...comment, generation: 2 })
    .expect(409)
  const thread = (
    await b
      .post(path + '/comments')
      .send(comment)
      .expect(201)
  ).body.data
  y.destroy()
  const t = base + '/comments/' + thread.id
  await a.patch(t).send({ content: 'no' }).expect(403)
  await b.patch(t).send({ content: 'Update' }).expect(200)
  const r = (
    await a
      .post(t + '/replies')
      .send({ content: 'Answer' })
      .expect(201)
  ).body.data
  await a
    .patch(base + '/replies/' + r.id)
    .send({ content: 'Answer 2' })
    .expect(200)
  await b.delete(base + '/replies/' + r.id).expect(403)
  await b.post(t + '/resolve').expect(200)
  await a.post(t + '/reopen').expect(200)
  await a.delete(t).expect(200)
  await db.documentState.update({
    where: { documentId: id },
    data: { checkpointAt: new Date(0), dirty: true },
  })
  await checkpoint()
  expect(
    (await a.get(path + '/versions')).body.data.some(
      (v: { versionName: string }) => v.versionName === 'Automatic checkpoint',
    ),
  ).toBe(true)
  const v = (
    await a
      .post(path + '/versions')
      .send({ versionName: 'First' })
      .expect(201)
  ).body.data
  await b.get(path + '/versions/' + v.id).expect(200)
  await b
    .post(path + '/versions/' + v.id + '/restore')
    .send({ expectedGeneration: 1 })
    .expect(403)
  await a
    .post(path + '/versions/' + v.id + '/restore')
    .send({ expectedGeneration: 1 })
    .expect(200)
  await a
    .post(path + '/versions/' + v.id + '/restore')
    .send({ expectedGeneration: 1 })
    .expect(409)
  expect((await b.get(path)).body.data.generation).toBe(2)
  expect((await a.get(path + '/versions')).body.data[0].versionName).toBe('Before restore')
  await a.delete(member).expect(200)
  await b.get(path).expect(404)
  await a.delete(path + '/permanent').expect(404)
  await a.delete(path).expect(200)
  await a.get(path).expect(404)
  await a.post(path + '/restore').expect(200)
  await a.delete(path).expect(200)
  await a.delete(path + '/permanent').expect(200)
  expect(await db.documentState.count({ where: { documentId: id } })).toBe(0)
})
