import { Router, type Request, type Response } from 'express'
import { z } from 'zod'
import { assertAllowed } from '../../../packages/database/src/index.ts'
import { authenticate } from './session.ts'
import { uuid } from '../../../packages/shared/models.ts'
export const router = Router()
const paths: Record<string, Record<string, unknown>> = {}
export const spec = {
  openapi: '3.1.0',
  info: {
    title: 'SyncDocs',
    version: '1.0.0',
    description: 'Use the same-origin web app or a cookie jar. Mutations need Origin and X-SyncDocs: 1.',
  },
  servers: [{ url: '/api/v1' }],
  components: {
    securitySchemes: {
      session: { type: 'apiKey', in: 'cookie', name: 'sd_access' },
      refresh: { type: 'apiKey', in: 'cookie', name: 'sd_refresh' },
    },
  },
  paths,
}
type Session = Awaited<ReturnType<typeof authenticate>>
type Params = Record<string, string>
type Ctx<T> = { input: T; p: Params; req: Request; res: Response; user: Session['user']; sid: string }
const schema = (v: z.ZodType) => {
  const obj = z.toJSONSchema(v, { io: 'input', unrepresentable: 'any' })
  delete obj.$schema
  return obj
}
const json = (s: unknown) => ({ 'application/json': { schema: s } })
export const empty = z.object({}).strict()
export function route<T extends z.ZodType>(
  method: 'get' | 'post' | 'patch' | 'delete',
  path: string,
  summary: string,
  validator: T,
  out: z.ZodType,
  handler: (c: Ctx<z.output<T>>) => Promise<unknown>,
  options: { public?: boolean; status?: number } = {},
) {
  const status = options.status ?? 200
  const keys = Array.from(path.matchAll(/:(\w+)/g), (x) => x[1])
  const url = path.replace(/:(\w+)/g, '{$1}')
  const input = schema(validator)
  const parameters: unknown[] = keys.map((name) => ({
    name,
    in: 'path',
    required: true,
    schema: schema(uuid),
  }))
  if (!options.public)
    parameters.push({
      name: 'X-SyncDocs-User',
      in: 'header',
      required: false,
      schema: schema(uuid),
      description: 'Reject a stale tab if the active account changed.',
    })
  if (method === 'get')
    for (const [name, field] of Object.entries(input.properties ?? {}))
      parameters.push({ in: 'query', name, schema: field })
  else
    parameters.push({
      in: 'header',
      name: 'X-SyncDocs',
      required: true,
      schema: { type: 'string', const: '1' },
    })
  paths[url] ??= {}
  paths[url][method] = {
    summary,
    tags: [path.split('/')[1]],
    security: path === '/auth/refresh' ? [{ refresh: [] }] : options.public ? [] : [{ session: [] }],
    parameters,
    ...((method === 'post' || method === 'patch') && !Object.is(validator, empty)
      ? { requestBody: { required: true, content: json(input) } }
      : {}),
    responses: {
      [status]: { description: 'Success', content: json(schema(z.object({ data: out }))) },
      default: {
        description: 'Validation, permission, resource, conflict, rate or service error',
        content: json(schema(z.object({ error: z.object({ message: z.string() }) }))),
      },
    },
  }
  router[method](path, async (req, res) => {
    const session = options.public ? undefined : await authenticate(req.cookies.sd_access)
    const expected = req.get('X-SyncDocs-User')
    if (session && expected && expected !== session.user.id) {
      res.set('X-Account-Changed', '1')
      assertAllowed(false, 409, 'Account changed. Reload this tab.')
    }
    const p = Object.fromEntries(keys.map((k) => [k, uuid.parse(req.params[k])]))
    const body = validator.parse(method === 'get' ? req.query : (req.body ?? {}))
    const data = await handler({
      input: body,
      p,
      req,
      res,
      user: session?.user as Session['user'],
      sid: session?.id ?? '',
    })
    const response = out.safeParse(JSON.parse(JSON.stringify(data)))
    if (!response.success) throw new Error('Invalid response shape')
    res.status(status).json({ data: response.data })
  })
}
