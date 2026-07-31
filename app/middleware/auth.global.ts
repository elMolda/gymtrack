export default defineNuxtRouteMiddleware(async (to) => {
  const publicPaths = ['/auth/login', '/auth/register']
  const isPublic = publicPaths.some((p) => to.path.startsWith(p))

  const { user, refresh } = useAppUser()

  // Always refresh on navigation so session stays in sync
  if (import.meta.server || !user.value) {
    await refresh()
  }

  if (!user.value && !isPublic) {
    return navigateTo('/auth/login')
  }

  if (user.value && isPublic) {
    return navigateTo('/')
  }
})
