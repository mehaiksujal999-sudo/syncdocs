import { z } from 'zod'
import bcrypt from 'bcryptjs'
import { db, userFields, assertAllowed } from '../../../packages/database/src/index.ts'
import { register, login, name, password, profile, ok } from '../../../packages/shared/models.ts'
import { route, empty } from './endpoint.ts'
import { production } from './config.ts'
import { issue, clear, hash, revoke } from './session.ts'
import { disconnect } from '../../collaboration/src/server.ts'
const open = { public: true }
route(
  'post',
  '/auth/register',
  'Register and start a session',
  register,
  profile,
  async ({ input, res }) => {
    assertAllowed(
      !production || !input.email.endsWith('@syncdocs.test'),
      400,
      'This domain is reserved for local demonstrations.',
    )
    const passwordHash = await bcrypt.hash(input.password, 12)
    const user = await db.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash,
      },
      select: userFields,
    })
    await issue(res, user.id, { passwordHash })
    return user
  },
  { ...open, status: 201 },
)
route(
  'post',
  '/auth/login',
  'Start a session',
  login,
  profile,
  async ({ input, res }) => {
    const u = await db.user.findUnique({ where: { email: input.email } })
    assertAllowed(
      u && !bcrypt.truncates(input.password) && (await bcrypt.compare(input.password, u.passwordHash)),
      401,
      'Email or password is incorrect.',
    )
    await issue(res, u.id, { passwordHash: u.passwordHash })
    return u
  },
  open,
)
route(
  'post',
  '/auth/refresh',
  'Rotate the refresh token',
  empty,
  profile,
  async ({ req, res }) => {
    const old = req.cookies.sd_refresh
    const session =
      typeof old === 'string' &&
      old &&
      (await db.session.findUnique({
        where: { tokenHash: hash(old) },
        include: { user: { select: userFields } },
      }))
    assertAllowed(session, 401, 'Sign in again.')
    await issue(res, session.userId, { previous: old })
    return session.user
  },
  open,
)
route(
  'post',
  '/auth/logout',
  'Revoke this session',
  empty,
  ok,
  async ({ req, res }) => {
    const revoked = await revoke(req.cookies.sd_access, req.cookies.sd_refresh)
    disconnect((peer) => revoked.some((r) => r.id === peer.sid))
    clear(res)
    return { ok: true }
  },
  open,
)
route('get', '/auth/me', 'Read current user', empty, profile, async ({ user }) => user)
route(
  'patch',
  '/auth/profile',
  'Update display name',
  z.object({ name }),
  profile,
  async ({ input, user }) => db.user.update({ where: { id: user.id }, data: input, select: userFields }),
)
route(
  'post',
  '/auth/change-password',
  'Replace password and revoke all sessions',
  z.object({ currentPassword: z.string().min(1).max(72), password }),
  ok,
  async ({ input, user, res }) => {
    const u = await db.user.findUniqueOrThrow({ where: { id: user.id } })
    assertAllowed(
      !bcrypt.truncates(input.currentPassword) &&
        (await bcrypt.compare(input.currentPassword, u.passwordHash)),
      403,
      'Current password is incorrect.',
    )
    const passwordHash = await bcrypt.hash(input.password, 12)
    await db.$transaction([
      db.user.update({ where: { id: user.id, passwordHash: u.passwordHash }, data: { passwordHash } }),
      db.session.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ])
    disconnect((c) => c.uid === user.id)
    clear(res)
    return { ok: true }
  },
)
