import '../apps/api/src/app.ts'
import { spec } from '../apps/api/src/endpoint.ts'
import { writeFileSync } from 'node:fs'
writeFileSync('docs/openapi.json', JSON.stringify(spec, null, 2) + '\n')
