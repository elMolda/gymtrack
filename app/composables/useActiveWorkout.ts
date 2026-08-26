import type { WorkoutExercise } from '#shared/types'
import { resolveExerciseKind } from '#shared/types'

export type ActiveWorkout = {
  startedAt: string
  exercises: WorkoutExercise[]
  /** Saved workout being continued after an accidental finish */
  persistedId?: string
  /** Duration already logged when the workout was finished */
  completedDurationMs?: number
  /** When the user resumed; timer = completedDurationMs + time since this */
  resumedAt?: string
}

export function activeWorkoutElapsedMs(w: ActiveWorkout): number {
  if (w.resumedAt && w.completedDurationMs != null) {
    const extra = Date.now() - Date.parse(w.resumedAt)
    return Math.max(0, w.completedDurationMs + (Number.isNaN(extra) ? 0 : extra))
  }
  const fromStart = Date.now() - Date.parse(w.startedAt)
  return Math.max(0, Number.isNaN(fromStart) ? 0 : fromStart)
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
        exercises: (parsed.exercises || []).map(normalizeExercise),
        persistedId: typeof parsed.persistedId === 'string' ? parsed.persistedId : undefined,
        completedDurationMs:
          typeof parsed.completedDurationMs === 'number' ? parsed.completedDurationMs : undefined,
        resumedAt: typeof parsed.resumedAt === 'string' ? parsed.resumedAt : undefined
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

  function updateExercise(index: number, patch: Partial<WorkoutExercise>) {
    const current = workout.value || load()
    if (!current) return
    if (index < 0 || index >= current.exercises.length) return
    const exercises = current.exercises.map((ex, i) => {
      if (i !== index) return ex
      return normalizeExercise({ ...ex, ...patch, sortOrder: i })
    })
    save({ ...current, exercises })
  }

  function removeExercise(index: number) {
    const current = workout.value || load()
    if (!current) return
    if (index < 0 || index >= current.exercises.length) return
    const exercises = current.exercises
      .filter((_, i) => i !== index)
      .map((ex, i) => ({ ...ex, sortOrder: i }))
    save({ ...current, exercises })
  }

  return { workout, load, save, clear, addExercise, updateExercise, removeExercise }
}
