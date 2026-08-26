import { getCloudflareBinding, getPrivateEnv } from '../utils/env'

const REQUIRED = [
  'DATABASE_URL',
  'BETTER_AUTH_SECRET',
  'BETTER_AUTH_URL'
] as const

const OPTIONAL = [
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'GEMINI_API_KEY',
  'CLOUDFLARE_ACCOUNT_ID',
  'CLOUDFLARE_API_TOKEN'
] as const

function resolveVisionLabel(event: Parameters<typeof getPrivateEnv>[0]) {
  const mode = (getPrivateEnv(event, 'VISION_PROVIDER') || 'gemini').toLowerCase()
  const hasGemini = Boolean(getPrivateEnv(event, 'GEMINI_API_KEY'))
  const hasWorkersAi =
    Boolean(getCloudflareBinding(event, 'AI')) ||
    (Boolean(getPrivateEnv(event, 'CLOUDFLARE_ACCOUNT_ID')) &&
      Boolean(getPrivateEnv(event, 'CLOUDFLARE_API_TOKEN')))

  if (mode === 'mock') return 'mock'
  if (mode === 'gemini') {
    if (!hasGemini) return 'gemini-missing-key'
    return 'gemini'
  }
  if (mode === 'workers-ai' || mode === 'workers_ai' || mode === 'cloudflare') {
    if (!hasWorkersAi) return 'workers-ai-missing'
    return 'workers-ai'
  }
  if (hasGemini) return hasWorkersAi ? 'gemini|fallback:workers-ai' : 'gemini'
  if (hasWorkersAi) return 'workers-ai'
  return 'mock'
}

/** Deploy smoke check — reports which secrets are present (not their values). */
export default defineEventHandler((event) => {
  const present: Record<string, boolean> = {}
  for (const key of REQUIRED) {
    present[key] = Boolean(getPrivateEnv(event, key))
  }
  for (const key of OPTIONAL) {
    present[key] = Boolean(getPrivateEnv(event, key))
  }
  present.AI_BINDING = Boolean(getCloudflareBinding(event, 'AI'))

  const cfEnv = (event.context as { cloudflare?: { env?: Record<string, unknown> } }).cloudflare?.env
  const globalEnv = (globalThis as { __env__?: Record<string, unknown> }).__env__

  const url = getPrivateEnv(event, 'DATABASE_URL') || ''
  let database = 'unset'
  if (url.includes('127.0.0.1') || url.includes('localhost')) database = 'local'
  else if (url.includes('neon.tech')) database = 'neon'
  else if (url) database = 'other'

  const ok = REQUIRED.every((key) => present[key])
  const ctx = event.context as { cloudflare?: { env?: unknown } }
  const req = (event as { req?: { runtime?: { cloudflare?: { env?: unknown } } } }).req
  setResponseStatus(event, ok ? 200 : 503)
  return {
    ok,
    database,
    present,
    vision: resolveVisionLabel(event),
    visionProvider: getPrivateEnv(event, 'VISION_PROVIDER') || 'gemini',
    envBags: {
      contextCloudflare: Boolean(ctx.cloudflare?.env),
      reqRuntimeCloudflare: Boolean(req?.runtime?.cloudflare?.env),
      globalEnv: Boolean(globalEnv)
    },
    envProbe: {
      cfDatabaseUrlType: cfEnv ? typeof cfEnv.DATABASE_URL : 'no-cf-env',
      globalDatabaseUrlType: globalEnv ? typeof globalEnv.DATABASE_URL : 'no-global-env'
    }
  }
})
