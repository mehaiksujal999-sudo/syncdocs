import { randomBytes } from 'node:crypto'
import { appendFileSync, readFileSync } from 'node:fs'
const env = readFileSync('.env', 'utf8')
if (!/^POSTGRES_ADMIN_PASSWORD=/m.test(env)) {
  appendFileSync('.env', '\nPOSTGRES_ADMIN_PASSWORD=' + randomBytes(36).toString('hex') + '\n')
  console.log(
    'Added a bootstrap password for fresh Compose volumes. Existing volumes keep their database roles.',
  )
} else console.log('Bootstrap configuration already present.')
