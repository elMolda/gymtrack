import type { WorkoutExercise } from '#shared/types'

export type ActiveWorkout = {
  startedAt: string
  exercises: WorkoutExercise[]
}

const KEY = 'gt_active_workout'

export function useActiveWorkout() {
  const workout = useState<ActiveWorkout | null>('active-workout', () => null)

  function load() {
    if (!import.meta.client) return null
    const raw = sessionStorage.getItem(KEY)
    if (!raw) {
      workout.value = null
      return null
    }
    try {
      workout.value = JSON.parse(raw) as ActiveWorkout
      return workout.value
    } catch {
      workout.value = null
      return null
    }
  }

  function save(next: ActiveWorkout) {
    workout.value = next
    if (import.meta.client) sessionStorage.setItem(KEY, JSON.stringify(next))
  }

  function clear() {
    workout.value = null
    if (import.meta.client) sessionStorage.removeItem(KEY)
  }

  function addExercise(ex: WorkoutExercise) {
    const current = workout.value || load()
    if (!current) return
    save({
      ...current,
      exercises: [...current.exercises, { ...ex, sortOrder: current.exercises.length }]
    })
  }

  return { workout, load, save, clear, addExercise }
}
