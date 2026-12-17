import jwt from 'jsonwebtoken'
import { Prisma } from '@prisma/client'
import { randomBytes, createHash } from 'node:crypto'
import { z } from 'zod'
import { db, assertAllowed, userFields, Failure } from '../../../packages/database/src/index.ts'
import { uuid } from '../../../packages/shared/models.ts'
import { env, production } from './config.ts'
import type { Response } from 'express'
export const random = () => randomBytes(32).toString('base64url')
export const hash = (token: string) => createHash('sha256').update(token).digest('hex')
const base = { httpOnly: true, secure: production, sameSite: 'strict' as const }
const authPath = '/api/v1/auth'
export function clear(res: Response) {
  res.clearCookie('sd_access', { ...base, path: '/api' })
  res.clearCookie('sd_refresh', { ...base, path: authPath })
}
export function jwtFor(payload: object, audience: 'api' | 'collab') {
  return jwt.sign(payload, env.JWT_SECRET, {
    audience,
    expiresIn: audience === 'api' ? '15m' : '45s',
    issuer: 'syncdocs',
    algorithm: 'HS256',
  })
}
export function verify(token: string, audience: 'api' | 'collab') {
  try {
    return jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'], issuer: 'syncdocs', audience })
  } catch {
    throw new Failure(401, 'Session expired. Sign in again.')
  }
}
export async function authenticate(token: string) {
  const { sid } = z.object({ sid: uuid }).parse(verify(token, 'api'))
  return activeSession(sid)
}
export async function activeSession(id: string) {
  const session = await db.session.findFirst({
    where: { id, revokedAt: null, expiresAt: { gt: new Date() } },
    select: { id: true, expiresAt: true, user: { select: userFields } },
  })
  assertAllowed(session, 401, 'Session expired. Sign in again.')
  return session
}

// A password change must not allow a pending login checked against an old
// hash to insert a session after revocation. Serialize both on the user row.
export async function startSession(
  userId: string,
  expectedHash: string,
  tokenHash: string,
  expiresAt: Date,
) {
  return db.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<
      { id: string }[]
    >`SELECT id FROM "User" WHERE id=${userId}::uuid AND "passwordHash"=${expectedHash} FOR UPDATE`
    assertAllowed(rows.length === 1, 401, 'Credentials changed. Sign in again.')
    return tx.session.create({ data: { tokenHash, userId, expiresAt } })
  })
}
export async function issue(
  res: Response,
  userId: string,
  proof: { previous: string } | { passwordHash: string },
) {
  const token = random(),
    tokenHash = hash(token)
  const expiresAt = new Date(Date.now() + 30 * 86400000)
  const session =
    'previous' in proof
      ? await db.session
          .update({
            where: {
              tokenHash: hash(proof.previous),
              revokedAt: null,
              expiresAt: { gt: new Date() },
              userId,
            },
            data: { tokenHash },
          })
          .catch((err) => {
            if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025')
              throw new Failure(401, 'Refresh expired.')
            throw err
          })
      : await startSession(userId, proof.passwordHash, tokenHash, expiresAt)
  res.cookie('sd_access', jwtFor({ sid: session.id }, 'api'), { ...base, path: '/api', maxAge: 900000 })
  res.cookie('sd_refresh', token, { ...base, path: authPath, expires: session.expiresAt })
}
export async function revoke(accessToken?: string, refresh?: string) {
  const selectors: Prisma.SessionWhereInput[] = []
  if (accessToken) {
    try {
      const { sid } = z.object({ sid: uuid }).parse(verify(accessToken, 'api'))
      selectors.push({ id: sid })
    } catch {
      /* An expired access cookie can still have an active refresh cookie. */
    }
  }
  if (typeof refresh === 'string' && refresh) selectors.push({ tokenHash: hash(refresh) })
  if (!selectors.length) return []
  return db.session.updateManyAndReturn({
    where: { OR: selectors, revokedAt: null },
    data: { revokedAt: new Date() },
    select: { id: true },
  })
}
