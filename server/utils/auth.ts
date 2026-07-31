import type { H3Event } from 'h3'
import { createError } from 'h3'
import type { WeightUnit } from '../../shared/units'
import { normalizeWeightUnit } from '../../shared/units'
import { users } from './db/schema'
import { auth, getAuth, upsertDomainUser } from '../internal/auth/provider'

export type AppUser = {
  id: string
  email: string
  username: string | null
  displayWeightUnit: WeightUnit
}

function toAppUser(row: typeof users.$inferSelect): AppUser {
  return {
    id: row.id,
    email: row.email,
    username: row.username,
    displayWeightUnit: normalizeWeightUnit(row.displayWeightUnit, 'kg')
  }
}

/**
 * Verify the Better Auth session and resolve to our owned `users.id`.
 * All server code should use this — never Better Auth APIs directly.
 */
export async function getSessionUser(event: H3Event): Promise<AppUser | null> {
  const session = await getAuth(event).api.getSession({ headers: event.headers })
  if (!session?.user) return null

  const domainUser = await upsertDomainUser({
    id: session.user.id,
    email: session.user.email,
    name: session.user.name
  })

  return toAppUser(domainUser)
}

export async function requireUser(event: H3Event): Promise<AppUser> {
  const user = await getSessionUser(event)
  if (!user) {
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized' })
  }
  return user
}

/** Re-export only what the API route needs to mount the handler. */
export { auth, getAuth }
