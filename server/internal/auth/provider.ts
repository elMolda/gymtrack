import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { eq } from 'drizzle-orm'
import type { H3Event } from 'h3'
import { getPrivateEnv, requirePrivateEnv } from '../../utils/env'
import { db } from '../../utils/db'
import * as schema from '../../utils/db/schema'
import { users } from '../../utils/db/schema'

const AUTH_PROVIDER = 'better-auth'

/** Upsert our owned `users` row from a Better Auth user. */
export async function upsertDomainUser(authUser: {
  id: string
  email: string
  name?: string | null
}) {
  const bySubject = await db.select().from(users).where(eq(users.authSubject, authUser.id)).limit(1)

  if (bySubject[0]) {
    return bySubject[0]
  }

  const byEmail = await db.select().from(users).where(eq(users.email, authUser.email)).limit(1)

  if (byEmail[0]) {
    const [updated] = await db
      .update(users)
      .set({
        authProvider: AUTH_PROVIDER,
        authSubject: authUser.id,
        username: byEmail[0].username ?? authUser.name ?? null,
        updatedAt: new Date()
      })
      .where(eq(users.id, byEmail[0].id))
      .returning()
    return updated
  }

  const [created] = await db
    .insert(users)
    .values({
      email: authUser.email,
      username: authUser.name ?? null,
      authProvider: AUTH_PROVIDER,
      authSubject: authUser.id
    })
    .returning()

  return created
}

function createAuth(event?: H3Event) {
  const primaryUrl = requirePrivateEnv(event, 'BETTER_AUTH_URL')
  const googleId = getPrivateEnv(event, 'GOOGLE_CLIENT_ID')
  const googleSecret = getPrivateEnv(event, 'GOOGLE_CLIENT_SECRET')

  return betterAuth({
    baseURL: {
      allowedHosts: [
        'gymtrack.elmoldasoft.us',
        'gymtrack-ezs.pages.dev',
        '*.gymtrack-ezs.pages.dev',
        'localhost:*',
        '127.0.0.1:*',
        '*.pages.dev'
      ],
      fallback: primaryUrl
    },
    secret: requirePrivateEnv(event, 'BETTER_AUTH_SECRET'),
    trustedOrigins: [
      primaryUrl,
      'https://gymtrack.elmoldasoft.us',
      'https://gymtrack-ezs.pages.dev',
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      'https://*.pages.dev'
    ],
    database: drizzleAdapter(db, {
      provider: 'pg',
      schema: {
        user: schema.user,
        session: schema.session,
        account: schema.account,
        verification: schema.verification
      }
    }),
    advanced: {
      useSecureCookies: primaryUrl.startsWith('https://'),
      defaultCookieAttributes: {
        sameSite: 'lax',
        secure: primaryUrl.startsWith('https://'),
        path: '/'
      }
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128
    },
    socialProviders:
      googleId && googleSecret
        ? {
            google: {
              clientId: googleId,
              clientSecret: googleSecret
            }
          }
        : undefined,
    account: {
      accountLinking: {
        enabled: true,
        trustedProviders: ['google']
      }
    },
    databaseHooks: {
      user: {
        create: {
          after: async (user) => {
            await upsertDomainUser(user)
          }
        }
      }
    }
  })
}

type Auth = ReturnType<typeof createAuth>

/**
 * Better Auth instance — only imported from the auth facade / API route.
 * Downstream app code must use `server/utils/auth`, never this module.
 */
let _auth: Auth | undefined

export function getAuth(event?: H3Event): Auth {
  if (!_auth) _auth = createAuth(event)
  return _auth
}

export const auth: Auth = new Proxy({} as Auth, {
  get(_target, prop, receiver) {
    if (!_auth) _auth = createAuth()
    const value = Reflect.get(_auth, prop, receiver)
    return typeof value === 'function' ? value.bind(_auth) : value
  }
})

export type AuthSession = Auth['$Infer']['Session']
