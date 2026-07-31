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

function readCloudflareEnv(event: H3Event, name: string): string | undefined {
  const ctx = event.context as {
    cloudflare?: { env?: Record<string, string | undefined> }
    env?: Record<string, string | undefined>
  }
  return nonEmpty(ctx.cloudflare?.env?.[name]) ?? nonEmpty(ctx.env?.[name])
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
 * 1. process.env (Node / `nuxt dev` without worker isolation)
 * 2. Nuxt runtimeConfig (hydrated in nuxt.config from .env.local)
 * 3. Cloudflare `platform.env` / nitro-cloudflare-dev secrets from the request event
 */
export function getPrivateEnv(event: H3Event | undefined, name: string): string | undefined {
  const fromProcess = nonEmpty(process.env[name])
  if (fromProcess) return fromProcess

  const req = resolveEvent(event)

  const fromConfig = readRuntimeConfig(req, name)
  if (fromConfig) return fromConfig

  if (req) {
    const fromPlatform = readCloudflareEnv(req, name)
    if (fromPlatform) return fromPlatform
  }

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
