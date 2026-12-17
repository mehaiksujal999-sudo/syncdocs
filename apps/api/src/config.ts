import { z } from 'zod'
const port = z.coerce.number().int().min(1).max(65535)
export const env = z
  .object({
    DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//),
    JWT_SECRET: z.string().min(40),
    APP_ORIGIN: z
      .string()
      .url()
      .refine((s) => URL.canParse(s) && /^https?:\/\//.test(s) && new URL(s).origin === s),
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    TRUST_PROXY: z.coerce.number().int().min(0).max(2).default(0),
    API_PORT: port.default(4000),
    WS_PORT: port.default(1234),
  })
  .parse(process.env)
export const production = env.NODE_ENV === 'production'
if (production && !env.APP_ORIGIN.startsWith('https://')) throw new Error('Production requires HTTPS')
if (env.WS_PORT === env.API_PORT) throw new Error('Use different HTTP and WS ports')
