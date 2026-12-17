import { app } from './app.ts'
import { env } from './config.ts'
import { listen } from '../../collaboration/src/server.ts'
import { db } from '../../../packages/database/src/index.ts'
await db.$connect()
if (
  env.NODE_ENV === 'production' &&
  (await db.user.findFirst({
    where: { email: { in: ['owner@syncdocs.test', 'editor@syncdocs.test', 'viewer@syncdocs.test'] } },
    select: { id: true },
  }))
) {
  throw new Error('Production requires a separate database without demo accounts.')
}
const shutdown = listen()
const http = app.listen(env.API_PORT, () =>
  console.info(JSON.stringify({ event: 'ready', rest: env.API_PORT, ws: env.WS_PORT })),
)
async function stop() {
  const deadline = setTimeout(() => process.exit(1), 15000)
  await new Promise<void>((resolve) => http.close(() => resolve()))
  await shutdown()
  await db.$disconnect()
  clearTimeout(deadline)
  process.exit(0)
}
process.once('SIGTERM', stop)
process.once('SIGINT', stop)
