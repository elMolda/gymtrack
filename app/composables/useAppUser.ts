import type { WeightUnit } from '#shared/units'

export type AppUser = {
  id: string
  email: string
  username: string | null
  displayWeightUnit: WeightUnit
}

export function useAppUser() {
  const user = useState<AppUser | null>('app-user', () => null)

  async function refresh() {
    try {
      const data = await $fetch<{ user: AppUser | null }>('/api/me')
      user.value = data.user
    } catch {
      user.value = null
    }
    return user.value
  }

  async function setDisplayUnit(unit: WeightUnit) {
    const data = await $fetch<{ displayWeightUnit: WeightUnit }>('/api/me/preferences', {
      method: 'PATCH',
      body: { displayWeightUnit: unit }
    })
    if (user.value) {
      user.value = { ...user.value, displayWeightUnit: data.displayWeightUnit }
    }
    return data.displayWeightUnit
  }

  return { user, refresh, setDisplayUnit }
}
