export default defineNuxtRouteMiddleware(async (to) => {
  const publicPaths = ['/auth/login', '/auth/register']
  const isPublic = publicPaths.some((p) => to.path.startsWith(p))

  const { user, refresh } = useAppUser()

  // SSR must read the session (OAuth is a full-page round trip). On the
  // client, only fetch when state is empty so a missed SSR cookie still
  // recovers instead of sticking on /auth/login.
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
