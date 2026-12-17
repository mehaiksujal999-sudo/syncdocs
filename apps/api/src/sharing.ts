import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import {
  db,
  access,
  mutate,
  lockDocument,
  assertAllowed,
  userFields,
  log,
} from '../../../packages/database/src/index.ts'
import { member, role, email, ok, uuid, accessChange } from '../../../packages/shared/models.ts'
import { hash, random } from './session.ts'
import { route, empty } from './endpoint.ts'
import { disconnect } from '../../collaboration/src/server.ts'
const D = '/documents/:id'
route(
  'get',
  D + '/members',
  'List collaborators as owner',
  empty,
  member.array(),
  async ({ user, p }) => {
    await access(p.id, user.id, 'own')
    return db.member.findMany({ where: { documentId: p.id }, include: { user: { select: userFields } } })
  },
)
route(
  'post',
  D + '/invitations',
  'Invite a registered email for 48 hours',
  z.object({ email, role }),
  z.object({ token: z.string(), expiresAt: z.string() }),
  async ({ p, input, user }) => {
    await access(p.id, user.id, 'own')
    const target = await db.user.findUnique({ where: { email: input.email } })
    assertAllowed(target && user.id !== target.id, 400, 'Enter another registered email.')
    const token = random(),
      expiresAt = new Date(Date.now() + 48 * 3600000)
    const documentId = p.id,
      invitedEmail = target.email
    await mutate(p.id, user.id, 'own', async (tx) => {
      assertAllowed(
        !(await tx.member.findUnique({
          where: { documentId_userId: { documentId, userId: target.id } },
        })),
        409,
        'Already a member.',
      )
      await tx.invitation.deleteMany({ where: { documentId, invitedEmail, acceptedAt: null } })
      await tx.invitation.create({
        data: {
          documentId,
          invitedEmail,
          expiresAt,
          role: input.role,
          createdBy: user.id,
          tokenHash: hash(token),
        },
      })
      await log(tx, p.id, user.id, 'invited a ' + input.role.toLowerCase())
    })
    return { token, expiresAt }
  },
  { status: 201 },
)
route(
  'post',
  '/invitations/accept',
  'Redeem a single-use invitation',
  z.object({ token: z.string().length(43) }),
  z.object({ id: uuid }),
  async ({ user, input }) =>
    db.$transaction(async (tx) => {
      const where = {
        tokenHash: hash(input.token),
        invitedEmail: user.email,
        acceptedAt: null,
        expiresAt: { gt: new Date() },
        document: { deletedAt: null },
      }
      const invite = await tx.invitation.findFirst({ where })
      assertAllowed(
        invite &&
          (await lockDocument(tx, invite.documentId)) &&
          (
            await tx.invitation.updateMany({
              where: { ...where, expiresAt: { gt: new Date() } },
              data: { acceptedAt: new Date() },
            })
          ).count === 1,
        403,
        'Invitation unavailable. Check the account and expiry.',
      )
      const { documentId, role } = invite
      await tx.member.create({ data: { documentId, role, userId: user.id } })
      await log(tx, documentId, user.id, 'joined as ' + role.toLowerCase())
      return { id: documentId }
    }),
)
for (const method of ['patch', 'delete'] as const)
  route(
    method,
    D + '/members/:userId',
    method === 'patch' ? 'Change role' : 'Remove member',
    method === 'patch' ? accessChange : empty,
    ok,
    async ({ user, p, input }) => {
      const where = { documentId_userId: { documentId: p.id, userId: p.userId } }
      const newRole = 'role' in input ? role.parse(input.role) : null
      await mutate(p.id, user.id, 'own', async (tx) => {
        if (newRole) await tx.member.update({ where, data: { role: newRole, grant: randomUUID() } })
        else await tx.member.delete({ where })
        const target = await tx.user.findUniqueOrThrow({ where: { id: p.userId } })
        await tx.invitation.deleteMany({
          where: { documentId: p.id, invitedEmail: target.email, acceptedAt: null },
        })
        await log(
          tx,
          p.id,
          user.id,
          newRole ? 'changed a role to ' + newRole.toLowerCase() : 'removed a collaborator',
        )
      })
      disconnect((c) => c.doc === p.id && c.uid === p.userId)
      return { ok: true }
    },
  )

const pending = z.object({ id: uuid, invitedEmail: email, role, expiresAt: z.string() })
route(
  'get',
  D + '/invitations',
  'List pending links without token material',
  empty,
  pending.array(),
  async ({ user, p }) => {
    await access(p.id, user.id, 'own')
    return db.invitation.findMany({
      where: { documentId: p.id, acceptedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true, invitedEmail: true, role: true, expiresAt: true },
      orderBy: { createdAt: 'desc' },
    })
  },
)
route('delete', D + '/invitations/:inviteId', 'Cancel a pending link', empty, ok, async ({ user, p }) =>
  mutate(p.id, user.id, 'own', async (tx) => {
    const deleted = await tx.invitation.deleteMany({
      where: { id: p.inviteId, documentId: p.id, acceptedAt: null },
    })
    assertAllowed(deleted.count === 1, 404, 'Invitation already used or unavailable.')
    await log(tx, p.id, user.id, 'cancelled an invitation')
    return { ok: true }
  }),
)
