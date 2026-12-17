import { existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

export function isolatedUrl(raw: string) {
  const url = new URL(raw)
  if (
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    !['127.0.0.1', 'localhost', 'db', '[::1]'].includes(url.hostname) ||
    !/^\/[A-Za-z0-9_-]+$/.test(url.pathname)
  )
    throw new Error('Use a local disposable PostgreSQL database for tests.')
  for (const key of url.searchParams.keys())
    if (!['schema', 'sslmode', 'connection_limit', 'connect_timeout'].includes(key))
      throw new Error('Unsupported test connection option.')
  url.searchParams.set('schema', 'syncdocs_test')
  return url.toString()
}

export function useTestDatabase() {
  if (existsSync('.env')) process.loadEnvFile('.env')
  if (process.env.NODE_ENV === 'production' || process.env.APP_ORIGIN?.startsWith('https:'))
    throw new Error('Use a local test environment.')
  process.env.DATABASE_URL = isolatedUrl(process.env.TEST_DATABASE_URL || process.env.DATABASE_URL || '')
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  useTestDatabase()
  const run = spawnSync(
    process.execPath,
    [
      'node_modules/prisma/build/index.js',
      'migrate',
      'deploy',
      '--schema',
      'packages/database/prisma/schema.prisma',
    ],
    { stdio: 'inherit' },
  )
  if (run.error) throw run.error
  process.exitCode = run.status ?? 1
}
