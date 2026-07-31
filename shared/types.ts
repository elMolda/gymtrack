import type { WeightUnit } from './units'
import { toKg } from './units'

export type { WeightUnit }

export type WorkoutSet = {
  id?: string
  reps: number
  sortOrder: number
}

export type WorkoutExercise = {
  id?: string
  name: string
  /** Value as logged (in `weightUnit`) */
  weight: number
  weightUnit: WeightUnit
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

export type LastExerciseHint = {
  name: string
  weight: number
  weightUnit: WeightUnit
  sets: number
  reps: number[]
}

export type InsightsPayload = {
  story: string
  displayUnit: WeightUnit
  totalVolume: number
  volumeChangePct: number
  avgDurationMs: number
  strongestLift: { name: string; weight: number; unit: WeightUnit } | null
  workoutCount: number
  volumes: number[]
  progression: Array<{
    name: string
    firstWeight: number
    lastWeight: number
    unit: WeightUnit
    sessions: number
    improved: boolean
  }>
}

export function formatDuration(ms: number): string {
  const mins = Math.floor(ms / 60000)
  if (mins < 60) return `${mins}m`
  return `${Math.floor(mins / 60)}h ${mins % 60}m`
}

export function exerciseVolumeKg(ex: WorkoutExercise): number {
  const kg = toKg(ex.weight, ex.weightUnit)
  return ex.sets.reduce((sum, s) => sum + s.reps * kg, 0)
}

export function workoutVolumeKg(exercises: WorkoutExercise[]): number {
  return exercises.reduce((sum, ex) => sum + exerciseVolumeKg(ex), 0)
}
