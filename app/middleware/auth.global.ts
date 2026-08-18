export default defineNuxtRouteMiddleware(async (to) => {
  const publicPaths = ['/auth/login', '/auth/register']
  const isPublic = publicPaths.some((p) => to.path.startsWith(p))

  const { user, refresh } = useAppUser()

  // Resolve the session during SSR and hydrate it into Nuxt state. Client
  // navigation should not pay for another /api/me round trip; auth-changing
  // actions explicitly call refresh() after they complete.
  if (import.meta.server) {
    await refresh()
  }

  if (!user.value && !isPublic) {
    return navigateTo('/auth/login')
  }

  if (user.value && isPublic) {
    return navigateTo('/')
  }
})
