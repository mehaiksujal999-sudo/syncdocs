import { z } from 'zod'
export const uuid = z.string().uuid()
export const name = z.string().trim().min(2).max(60)
export const email = z.string().trim().email('Enter a valid email address').max(254).toLowerCase()
export const password = z
  .string()
  .min(10, 'Use 10 or more characters')
  .refine((v) => new TextEncoder().encode(v).length <= 72, 'Use at most 72 bytes')
export const login = z.object({ email, password: z.string().min(1).max(100) })
export const register = z.object({ email, name, password })
export const title = z.string().trim().min(1).max(140)
export const role = z.enum(['EDITOR', 'VIEWER'])
export const bodyText = z.string().trim().min(1).max(4000)
export const person = z.object({ id: uuid, name })
export const profile = person.extend({ email })
export const record = z.object({
  id: uuid,
  title,
  owner: person,
  role: z.enum(['OWNER', 'EDITOR', 'VIEWER']),
  grant: uuid,
  generation: z.number(),
  favorite: z.boolean(),
  shared: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
  deletedAt: z.string().nullable(),
})
export const member = z.object({ user: profile, role })
export const reply = z.object({
  id: uuid,
  author: person,
  content: bodyText,
  createdAt: z.string(),
  updatedAt: z.string(),
})
export const thread = reply.extend({
  quote: z.string(),
  startAnchor: z.string(),
  endAnchor: z.string(),
  generation: z.number(),
  resolvedAt: z.string().nullable(),
  replies: reply.array(),
})
export const version = z.object({
  id: uuid,
  versionName: z.string(),
  generation: z.number(),
  createdAt: z.string(),
  creator: person.nullable(),
})
export const activity = z.object({
  id: uuid,
  action: z.string(),
  user: person.nullable(),
  createdAt: z.string(),
})
export type User = z.infer<typeof profile>
export type Doc = z.infer<typeof record>
export type Thread = z.infer<typeof thread>
export type Version = z.infer<typeof version>
export type Activity = z.infer<typeof activity>
export type Member = z.infer<typeof member>
export const canEdit = (r: Doc['role']) => r === 'OWNER' || r === 'EDITOR'
export const room = (d: Pick<Doc, 'id' | 'generation'>) => d.id + '.' + d.generation
export const cacheKey = (u: string, d: Doc) => ['syncdocs', u, room(d), d.grant].join(':')
export function identity(user: Pick<User, 'id' | 'name'>) {
  // Deterministic, dark enough for a white caret label and stable across sessions.
  const seed = parseInt(user.id.slice(0, 8), 16)
  const hue = seed % 360
  const scale = 0.3 + (Math.floor(seed / 360) % 11) / 100
  const channel = (n: number) => {
    const k = (n + hue / 30) % 12
    return Math.round(255 * (scale - 0.74 * scale * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
      .toString(16)
      .padStart(2, '0')
  }
  return { id: user.id, name: user.name, color: '#' + channel(0) + channel(8) + channel(4) }
}
export const page = z.object({ page: z.coerce.number().int().min(1).max(100000).default(1) })
export const ok = z.object({ ok: z.boolean() })
export const accessChange = z.object({ role })
