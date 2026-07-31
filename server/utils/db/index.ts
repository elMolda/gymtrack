import { neon } from '@neondatabase/serverless'
import { drizzle as drizzleNeonHttp } from 'drizzle-orm/neon-http'
import { drizzle as drizzlePostgres } from 'drizzle-orm/postgres-js'
import type { H3Event } from 'h3'
import postgres from 'postgres'
import { requirePrivateEnv } from '../env'
import * as schema from './schema'

/**
 * Drizzle client.
 *
 * - Neon (`*.neon.tech`): HTTP driver — required on Cloudflare Pages (edge).
 * - Local Postgres: TCP via postgres.js.
 *
 * Lazy so `nuxt build` succeeds without DATABASE_URL; value is read at request time.
 */
function createDb(event?: H3Event) {
  // requirePrivateEnv resolves the request event via Nitro asyncContext when omitted
  const url = requirePrivateEnv(event, 'DATABASE_URL')

  if (url.includes('neon.tech')) {
    return drizzleNeonHttp(neon(url), { schema })
  }

  return drizzlePostgres(postgres(url, { prepare: false }), { schema })
}

type Database = ReturnType<typeof createDb>

let _db: Database | undefined
let _dbUrl: string | undefined

export function getDb(event?: H3Event): Database {
  const url = requirePrivateEnv(event, 'DATABASE_URL')
  if (!_db || _dbUrl !== url) {
    _db = createDb(event)
    _dbUrl = url
  }
  return _db
}

/** Lazy proxy for modules that import `db` at top level (auth adapter). */
export const db: Database = new Proxy({} as Database, {
  get(_target, prop, receiver) {
    const instance = getDb()
    const value = Reflect.get(instance as object, prop, receiver)
    return typeof value === 'function' ? value.bind(instance) : value
  }
})

export type { Database }
export * from './schema'
