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

function cloudflareEnv(event: H3Event): Record<string, unknown> | undefined {
  const ctx = event.context as {
    cloudflare?: { env?: Record<string, unknown> }
    env?: Record<string, unknown>
  }
  return ctx.cloudflare?.env || ctx.env
}

function readCloudflareEnv(event: H3Event, name: string): string | undefined {
  return nonEmpty(cloudflareEnv(event)?.[name])
}

/** Non-string bindings (e.g. Workers AI `AI`). */
export function getCloudflareBinding<T>(event: H3Event | undefined, name: string): T | undefined {
  const req = resolveEvent(event)
  if (!req) return undefined
  const value = cloudflareEnv(req)?.[name]
  return value == null ? undefined : (value as T)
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
 * 1. Cloudflare `platform.env` / nitro-cloudflare-dev secrets from the request event
 * 2. process.env (Node / `nuxt dev` without worker isolation)
 * 3. Nuxt runtimeConfig (hydrated in nuxt.config from .env.local)
 *
 * Cloudflare must be first: a direct Pages deployment can be built on a
 * machine with `.env.local`, and those build-time values must never override
 * the production secrets attached to the request.
 */
export function getPrivateEnv(event: H3Event | undefined, name: string): string | undefined {
  const req = resolveEvent(event)

  if (req) {
    const fromPlatform = readCloudflareEnv(req, name)
    if (fromPlatform) return fromPlatform
  }

  const fromProcess = nonEmpty(process.env[name])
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
