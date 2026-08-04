import type { WorkoutExercise } from '#shared/types'
import { resolveExerciseKind } from '#shared/types'

export type ActiveWorkout = {
  startedAt: string
  exercises: WorkoutExercise[]
}

const KEY = 'gt_active_workout'

function normalizeExercise(ex: WorkoutExercise): WorkoutExercise {
  const kind = ex.kind === 'cardio' || ex.kind === 'strength' ? ex.kind : resolveExerciseKind(ex.name)
  return {
    ...ex,
    kind,
    sets: Array.isArray(ex.sets) ? ex.sets : [],
    durationSec: ex.durationSec ?? null,
    level: ex.level ?? null
  }
}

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
      const parsed = JSON.parse(raw) as ActiveWorkout
      workout.value = {
        ...parsed,
        exercises: (parsed.exercises || []).map(normalizeExercise)
      }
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
      exercises: [...current.exercises, { ...normalizeExercise(ex), sortOrder: current.exercises.length }]
    })
  }

  return { workout, load, save, clear, addExercise }
}
