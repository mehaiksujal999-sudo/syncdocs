import { it, expect } from 'vitest'
import { isolatedUrl } from '../../scripts/test-db'
import { restrictPresence } from '../../apps/collaboration/src/server'
import { identity } from '../../packages/shared/models'
import { randomUUID } from 'node:crypto'
it('uses a dedicated schema and rejects remote or redirected test connections', () => {
  expect(isolatedUrl('postgresql://localhost/local?schema=public')).toContain('schema=syncdocs_test')
  expect(() => isolatedUrl('postgresql://host.invalid/main')).toThrow()
  expect(() => isolatedUrl('postgresql://localhost/main?host=host.invalid')).toThrow()
})
it('protects another participant’s awareness and replaces untrusted display fields', () => {
  const user = identity({ id: randomUUID(), name: 'Writer' })
  const states = new Map<number, Record<string, unknown>>([
    [4, { user: { name: 'Other' } }],
    [8, { cursor: 'not a position' }],
  ])
  const removals = new Set([4, 6])
  restrictPresence(states, removals, { user, client: 8 }, new Map([[4, {}]]))
  expect([...states]).toEqual([[8, { cursor: null, user }]])
  expect(removals.size).toBe(0)
})
