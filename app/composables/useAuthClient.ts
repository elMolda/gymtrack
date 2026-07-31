import { createAuthClient } from 'better-auth/vue'

let client: ReturnType<typeof createAuthClient> | null = null

export function useAuthClient() {
  if (!client) {
    client = createAuthClient()
  }
  return client
}
