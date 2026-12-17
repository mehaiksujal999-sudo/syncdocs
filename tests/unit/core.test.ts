import { expect, it } from 'vitest'
import * as Y from 'yjs'
import { randomUUID } from 'node:crypto'
import { jwtFor, verify, hash, random } from '../../apps/api/src/session.ts'
import { register, cacheKey, room, type Doc, canEdit } from '../../packages/shared/models.ts'
import { anchor, mayChange } from '../../apps/api/src/comments.ts'
import { initial, describe, type Row } from '../../packages/database/src/index.ts'
it('binds JWTs to the intended audience and hashes opaque tokens', () => {
  const token = jwtFor({ sid: 'id' }, 'api')
  expect(verify(token, 'api')).toMatchObject({ sid: 'id' })
  expect(() => verify(token, 'collab')).toThrow()
  const value = random()
  expect(hash(value)).toHaveLength(64)
  expect(hash(value)).not.toBe(hash(random()))
})
it('normalizes email and measures bcrypt length in bytes', () => {
  const valid = { name: 'User', email: ' A@Example.com ', password: 'abcde12345' }
  expect(register.parse(valid).email).toBe('a@example.com')
  expect(register.safeParse({ ...valid, email: 'wrong' }).success).toBe(false)
  expect(register.safeParse({ ...valid, password: '😀'.repeat(19) }).success).toBe(false)
})
it('rejects absent membership and keeps owners separate', () => {
  const row = { members: [], ownerId: 'a', favorites: [], _count: { members: 0 } } as unknown as Row
  expect(describe(row, 'a').role).toBe('OWNER')
  expect(() => describe(row, 'b')).toThrow()
  expect(canEdit('VIEWER')).toBe(false)
  expect(canEdit('EDITOR')).toBe(true)
})
it('allows moderation but forbids rewriting another author', () => {
  expect(mayChange(false, true, false)).toBe(false)
  expect(mayChange(false, true, true)).toBe(true)
  expect(mayChange(false, false, true)).toBe(false)
  expect(mayChange(true, false, false)).toBe(true)
  expect(anchor.safeParse('garbage').success).toBe(false)
})
it('isolates account, grant and restored generation', () => {
  const d = { id: randomUUID(), generation: 1, grant: randomUUID() } as Doc
  const previous = cacheKey('a', d)
  expect(cacheKey('b', d)).not.toEqual(previous)
  expect(cacheKey('a', { ...d, grant: randomUUID() })).not.toEqual(previous)
  expect(room(d)).not.toEqual(room({ ...d, generation: 2, id: d.id } as Doc))
})
it('merges concurrent inserts, deletes and duplicate deliveries', () => {
  const bytes = initial([['paragraph', 'abcd']])
  const peers = [new Y.Doc(), new Y.Doc()]
  const texts = peers.map((doc) => {
    Y.applyUpdate(doc, bytes)
    return (doc.getXmlFragment('default').get(0) as Y.XmlElement).get(0) as Y.XmlText
  })
  const pos = Y.createRelativePositionFromTypeIndex(texts[0], 3)
  texts[0].insert(0, 'x')
  texts[1].delete(1, 1)
  const [a, b] = peers.map((doc) => Y.encodeStateAsUpdate(doc))
  for (const delta of [b, a, b]) for (const doc of peers) Y.applyUpdate(doc, delta)
  expect(texts.map((t) => t.toString())).toEqual(['xacd', 'xacd'])
  expect(peers.map((d) => Y.createAbsolutePositionFromRelativePosition(pos, d)?.index)).toEqual([3, 3])
  peers.forEach((doc) => doc.destroy())
})
