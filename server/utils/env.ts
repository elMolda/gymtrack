import type { H3Event } from 'h3'
import { useEvent } from 'nitropack/runtime'

const RUNTIME_KEYS: Record<string, string> = {
  DATABASE_URL: 'databaseUrl',
  BETTER_AUTH_SECRET: 'betterAuthSecret',
  BETTER_AUTH_URL: 'betterAuthUrl',
  GOOGLE_CLIENT_ID: 'googleClientId',
  GOOGLE_CLIENT_SECRET: 'googleClientSecret',
  GEMINI_API_KEY: 'geminiApiKey',
  GEMINI_MODEL: 'geminiModel',
  VISION_PROVIDER: 'visionProvider',
  WORKERS_AI_MODEL: 'workersAiModel',
  CLOUDFLARE_ACCOUNT_ID: 'cloudflareAccountId',
  CLOUDFLARE_API_TOKEN: 'cloudflareApiToken',
  R2_ACCOUNT_ID: 'r2AccountId',
  R2_ACCESS_KEY_ID: 'r2AccessKeyId',
  R2_SECRET_ACCESS_KEY: 'r2SecretAccessKey',
  R2_BUCKET: 'r2Bucket',
  R2_PUBLIC_URL: 'r2PublicUrl'
}

function nonEmpty(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined
}

/** Resolve the current request event when callers omit it (Better Auth adapter, Proxies). */
function resolveEvent(event?: H3Event): H3Event | undefined {
  if (event) return event
  try {
    return useEvent()
  } catch {
    return undefined
  }
}

function asEnvBag(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== 'object') return undefined
  return value as Record<string, unknown>
}

/**
 * Raw Cloudflare env objects (do not Object.assign / Object.keys them).
 * Pages secrets are non-enumerable bindings — copying the env bag drops them
 * while wrangler.toml bindings like `AI` survive.
 */
function cloudflareEnvBags(event: H3Event): Record<string, unknown>[] {
  const bags: Record<string, unknown>[] = []
  const seen = new Set<Record<string, unknown>>()

  const add = (value: unknown) => {
    const bag = asEnvBag(value)
    if (!bag || seen.has(bag)) return
    seen.add(bag)
    bags.push(bag)
  }

  const ctx = event.context as {
    cloudflare?: { env?: Record<string, unknown> }
    env?: Record<string, unknown>
    _platform?: { cloudflare?: { env?: Record<string, unknown> } }
  }
  add(ctx.cloudflare?.env)
  add(ctx._platform?.cloudflare?.env)
  add(ctx.env)

  const req = (event as { req?: { runtime?: { cloudflare?: { env?: Record<string, unknown> } } } }).req
  add(req?.runtime?.cloudflare?.env)

  const nodeReq = (
    event as { node?: { req?: { runtime?: { cloudflare?: { env?: Record<string, unknown> } } } } }
  ).node?.req
  add(nodeReq?.runtime?.cloudflare?.env)

  add((globalThis as { __env__?: Record<string, unknown> }).__env__)

  return bags
}

function readCloudflareEnv(event: H3Event, name: string): string | undefined {
  for (const bag of cloudflareEnvBags(event)) {
    const value = nonEmpty(bag[name])
    if (value) return value
  }
  return undefined
}

/** Non-string bindings (e.g. Workers AI `AI`). */
export function getCloudflareBinding<T>(event: H3Event | undefined, name: string): T | undefined {
  const req = resolveEvent(event)
  if (!req) return undefined
  for (const bag of cloudflareEnvBags(req)) {
    const value = bag[name]
    if (value != null) return value as T
  }
  return undefined
}

function readRuntimeConfig(event: H3Event | undefined, name: string): string | undefined {
  const key = RUNTIME_KEYS[name]
  if (!key) return undefined
  try {
    const config = (event ? useRuntimeConfig(event) : useRuntimeConfig()) as Record<string, unknown>
    return nonEmpty(config[key])
  } catch {
    return undefined
  }
}

/**
 * Read a private env var on both local (process / .env) and Cloudflare Pages.
 *
 * Order:
 * 1. Cloudflare request env (Pages secrets + wrangler bindings) — must win in production
 * 2. process.env (Node / `nuxt dev`; also `NUXT_*` runtimeConfig aliases)
 * 3. Nuxt runtimeConfig (build-time defaults / NUXT_* overlay via useRuntimeConfig(event))
 *
 * Do not prefer runtimeConfig over Cloudflare: Git Pages builds bake empty
 * `runtimeConfig.databaseUrl = process.env.DATABASE_URL || ''`, and Nuxt only
 * overlays `NUXT_DATABASE_URL` at runtime — not `DATABASE_URL`.
 */
export function getPrivateEnv(event: H3Event | undefined, name: string): string | undefined {
  const req = resolveEvent(event)

  // `nuxt dev` + nitro-cloudflare-dev can inject remote Pages secrets. Local
  // `.env.local` must win so the app talks to Docker Postgres, not Neon.
  if (import.meta.dev) {
    const fromProcess = nonEmpty(process.env[name]) || nonEmpty(process.env[`NUXT_${name}`])
    if (fromProcess) return fromProcess
  }

  if (req) {
    const fromPlatform = readCloudflareEnv(req, name)
    if (fromPlatform) return fromPlatform
  }

  const fromProcess = nonEmpty(process.env[name]) || nonEmpty(process.env[`NUXT_${name}`])
  if (fromProcess) return fromProcess

  const fromConfig = readRuntimeConfig(req, name)
  if (fromConfig) return fromConfig

  return undefined
}

export function requirePrivateEnv(event: H3Event | undefined, name: string): string {
  const value = getPrivateEnv(event, name)
  if (!value) {
    throw new Error(`${name} is not set`)
  }
  return value
}

/** Request-scoped env helper — prefer this in handlers. */
export function envOf(event: H3Event) {
  return {
    get: (name: string) => getPrivateEnv(event, name),
    require: (name: string) => requirePrivateEnv(event, name)
  }
}
