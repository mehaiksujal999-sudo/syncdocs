import { PrismaClient } from '@prisma/client'
const db = new PrismaClient()
try {
  const roles =
    await db.$queryRaw`SELECT rolsuper,rolcreaterole,rolcreatedb FROM pg_roles WHERE rolname = current_user`
  const role = roles[0]
  if (!role) throw new Error('Database user unavailable')
  if (role.rolsuper || role.rolcreaterole || role.rolcreatedb) {
    const warning =
      'Use an unprivileged SyncDocs database owner. See docs/DEPLOYMENT.md for existing volumes.'
    if (process.env.NODE_ENV === 'production') throw new Error(warning)
    console.warn(warning)
  }
} finally {
  await db.$disconnect()
}
