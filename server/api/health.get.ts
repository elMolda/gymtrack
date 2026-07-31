import { getPrivateEnv } from '../utils/env'

const REQUIRED = [
  'DATABASE_URL',
  'BETTER_AUTH_SECRET',
  'BETTER_AUTH_URL'
] as const

const OPTIONAL = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GEMINI_API_KEY'] as const

/** Deploy smoke check — reports which secrets are present (not their values). */
export default defineEventHandler((event) => {
  const present: Record<string, boolean> = {}
  for (const key of REQUIRED) {
    present[key] = Boolean(getPrivateEnv(event, key))
  }
  for (const key of OPTIONAL) {
    present[key] = Boolean(getPrivateEnv(event, key))
  }

  const ok = REQUIRED.every((key) => present[key])
  setResponseStatus(event, ok ? 200 : 503)
  return {
    ok,
    present,
    vision: getPrivateEnv(event, 'GEMINI_API_KEY') ? 'gemini' : 'mock'
  }
})
