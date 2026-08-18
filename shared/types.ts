import type { ExerciseKind } from './exerciseKind'
import { formatExerciseDuration } from './exerciseKind'
import type { WeightUnit } from './units'
import { toKg } from './units'

export type { WeightUnit, ExerciseKind }
export { formatExerciseDuration, isCardioExerciseName, resolveExerciseKind } from './exerciseKind'

export type WorkoutSet = {
  id?: string
  reps: number
  sortOrder: number
}

export type WorkoutExercise = {
  id?: string
  name: string
  kind: ExerciseKind
  /** Value as logged (in `weightUnit`) — unused for cardio */
  weight: number
  weightUnit: WeightUnit
  /** Cardio: session length in seconds */
  durationSec?: number | null
  /** Cardio: machine level / incline / resistance */
  level?: number | null
  photoUrl: string | null
  sortOrder: number
  sets: WorkoutSet[]
}

export type WorkoutSummary = {
  id: string
  startedAt: string
  finishedAt: string | null
  durationMs: number | null
  exerciseCount: number
  /** Total volume in kg (canonical) */
  volumeKg: number
  exercises: WorkoutExercise[]
}

export type WorkoutListItem = Omit<WorkoutSummary, 'exercises'>

export type LastExerciseHint = {
  name: string
  kind: ExerciseKind
  weight: number
  weightUnit: WeightUnit
  sets: number
  reps: number[]
  durationSec?: number | null
  level?: number | null
}

export type InsightsStoryBeat = {
  label: string
  detail: string
  warn?: boolean
}

export type InsightsVolumePoint = {
  date: string
  label: string
  value: number
  relative: number
}

export type InsightsExerciseProgress = {
  name: string
  firstWeight: number
  lastWeight: number
  /** Display unit for strength; ignored when metric is minutes */
  unit: WeightUnit
  metric: 'weight' | 'minutes'
  sessions: number
  improved: boolean
  changePct: number
}

export type InsightsMuscleGroup = {
  id: string
  label: string
  short: string
  first: number
  last: number
  unit: WeightUnit
  sessions: number
  improved: boolean
  quiet: boolean
  daysSinceLast: number | null
  spark: number[]
  meta: string
  badge: 'up' | 'stable' | 'quiet'
  exercises: InsightsExerciseProgress[]
}

export type InsightsPayload = {
  story: {
    headline: string
    beats: InsightsStoryBeat[]
  }
  displayUnit: WeightUnit
  snapshot: {
    workoutsLast7Days: number
    workoutsPrior7Days: number
    lastSessionVsUsualPct: number | null
    heaviestLift: { name: string; weight: number; unit: WeightUnit } | null
    strongestGroup: { id: string; label: string } | null
  }
  volumes: InsightsVolumePoint[]
  muscleGroups: InsightsMuscleGroup[]
}

export function formatDuration(ms: number): string {
  const mins = Math.floor(ms / 60000)
  if (mins < 60) return `${mins}m`
  return `${Math.floor(mins / 60)}h ${mins % 60}m`
}

export function exerciseVolumeKg(ex: WorkoutExercise): number {
  if (ex.kind === 'cardio') return 0
  const kg = toKg(ex.weight, ex.weightUnit)
  return ex.sets.reduce((sum, s) => sum + s.reps * kg, 0)
}

export function workoutVolumeKg(exercises: WorkoutExercise[]): number {
  return exercises.reduce((sum, ex) => sum + exerciseVolumeKg(ex), 0)
}

export function formatExerciseMeta(ex: WorkoutExercise): string {
  if (ex.kind === 'cardio') {
    const parts: string[] = []
    if (ex.durationSec != null && ex.durationSec > 0) {
      parts.push(formatExerciseDuration(ex.durationSec))
    }
    if (ex.level != null && !Number.isNaN(Number(ex.level))) {
      parts.push(`Level ${ex.level}`)
    }
    return parts.length ? parts.join(' · ') : 'Cardio'
  }
  const totalReps = ex.sets.reduce((a, s) => a + s.reps, 0)
  return `${ex.sets.length} sets · ${totalReps} reps`
}
