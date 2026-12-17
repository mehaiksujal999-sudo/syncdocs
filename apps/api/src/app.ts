import express, { type ErrorRequestHandler } from 'express'
import cookieParser from 'cookie-parser'
import helmet from 'helmet'
import { rateLimit } from 'express-rate-limit'
import swagger from 'swagger-ui-express'
import { Prisma } from '@prisma/client'
import { z } from 'zod'
import { db, Failure } from '../../../packages/database/src/index.ts'
import { ok } from '../../../packages/shared/models.ts'
import { env, production } from './config.ts'
import { router, spec, route, empty } from './endpoint.ts'
import './auth.ts'
import './documents.ts'
import './sharing.ts'
import './comments.ts'
import './history.ts'
export const app = express()
app.disable('x-powered-by')
app.set('trust proxy', env.TRUST_PROXY || false)
if (production)
  app.use((req, res, next) => {
    const start = performance.now()
    res.on('finish', () =>
      console.info(
        JSON.stringify({
          event: 'http',
          method: req.method,
          route: req.route?.path ?? 'unknown',
          status: res.statusCode,
          ms: Math.round(performance.now() - start),
        }),
      ),
    )
    next()
  })
app.use(
  helmet({
    contentSecurityPolicy: production ? undefined : false,
    strictTransportSecurity: production ? undefined : false,
  }),
)
app.use((req, res, next) => {
  res.set('Cache-Control', 'no-store')
  if (
    !['GET', 'HEAD'].includes(req.method) &&
    (req.get('origin') !== env.APP_ORIGIN || req.get('x-syncdocs') !== '1')
  ) {
    return next(new Failure(403, 'Origin or CSRF header rejected.'))
  }
  next()
})
const limit = (max: number) =>
  rateLimit({
    windowMs: 60000,
    limit: max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: { message: 'Too many requests. Try again in a minute.' } },
  })
const generalLimit = limit(360),
  probeLimit = limit(120)
// Health probes must not fail because of an unrelated client rate bucket.
app.use('/api/v1', (req, res, next) => {
  if (req.method === 'GET' && ['/health', '/ready'].includes(req.path)) return probeLimit(req, res, next)
  return generalLimit(req, res, next)
})
app.use(['/api/v1/auth/login', '/api/v1/auth/register', '/api/v1/auth/change-password'], limit(25))
app.use(express.json({ limit: '64kb' }), cookieParser())
route('get', '/health', 'Liveness', empty, ok, async () => ({ ok: true }), { public: true })
route(
  'get',
  '/ready',
  'Check PostgreSQL schema',
  empty,
  ok,
  async () => {
    try {
      // Probe the actual collaboration schema, including the journal migration.
      await db.$queryRaw`SELECT u.id AS user_id, d.dirty, j.id AS update_id FROM "User" u
        CROSS JOIN "DocumentState" d CROSS JOIN "DocumentUpdate" j LIMIT 0`
    } catch {
      throw new Failure(503, 'Database unavailable.')
    }
    return { ok: true }
  },
  { public: true },
)
if (!production) {
  app.get('/api/openapi.json', (_req, res) => res.json(spec))
  app.use(
    '/api/docs',
    swagger.serve,
    swagger.setup(spec, {
      swaggerOptions: {
        requestInterceptor: (req: { headers: Record<string, string> }) => {
          req.headers['X-SyncDocs'] = '1'
          return req
        },
      },
    }),
  )
}
app.use('/api/v1', router)
app.use((_req, _res, next) => next(new Failure(404, 'Route unavailable.')))
const errors: ErrorRequestHandler = (err, _req, res, _next) => {
  let status = 500,
    message = 'Unexpected server error.'
  if (err instanceof Failure) {
    status = err.status
    message = err.message
  } else if (err instanceof z.ZodError) {
    status = 400
    message = err.issues[0].message
  } else if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      status = 409
      message = 'Email or record already exists.'
    }
    if (['P2025', 'P2003'].includes(err.code)) {
      status = 404
      message = 'Record unavailable.'
    }
  } else if (err.status === 413 || err.status === 400) {
    status = err.status
    message = 'Invalid or oversized request.'
  }
  if (status >= 500) console.error(JSON.stringify({ status, type: err.name, code: err.code }))
  res.status(status).json({ error: { message } })
}
app.use(errors)
