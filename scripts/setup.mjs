import { randomBytes } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
const secret = () => randomBytes(36).toString('hex')
const password = secret()
const env = readFileSync('.env.example', 'utf8')
  .replace('JWT_SECRET=', 'JWT_SECRET=' + secret())
  .replace('POSTGRES_ADMIN_PASSWORD=', 'POSTGRES_ADMIN_PASSWORD=' + secret())
  .replace('POSTGRES_PASSWORD=', 'POSTGRES_PASSWORD=' + password)
  .replace(
    'DATABASE_URL=',
    'DATABASE_URL=postgresql://syncdocs:' + password + '@localhost:5432/syncdocs',
  )
  .replace('ALLOW_DEMO_SEED=false', 'ALLOW_DEMO_SEED=true')
writeFileSync('.env', env, { flag: 'wx', mode: 0o600 })
console.log('Created a local .env with random secrets. Keep it private.')
