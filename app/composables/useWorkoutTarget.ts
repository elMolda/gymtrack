const APPEND_KEY = 'gt_append_workout_id'

export function useWorkoutTarget() {
  function setAppendWorkoutId(id: string | null) {
    if (!import.meta.client) return
    if (id) sessionStorage.setItem(APPEND_KEY, id)
    else sessionStorage.removeItem(APPEND_KEY)
  }

  function getAppendWorkoutId(): string | null {
    if (!import.meta.client) return null
    return sessionStorage.getItem(APPEND_KEY)
  }

  function returnPath() {
    const id = getAppendWorkoutId()
    return id ? `/workout/summary/${id}` : '/workout'
  }

  return { setAppendWorkoutId, getAppendWorkoutId, returnPath }
}
