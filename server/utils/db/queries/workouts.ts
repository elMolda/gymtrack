import { and, desc, eq } from 'drizzle-orm'
import type { ExerciseKind } from '../../../../shared/exerciseKind'
import { resolveExerciseKind } from '../../../../shared/exerciseKind'
import type {
  InsightsPayload,
  LastExerciseHint,
  WorkoutExercise,
  WorkoutSummary
} from '../../../../shared/types'
import { workoutVolumeKg } from '../../../../shared/types'
import {
  convertWeight,
  fromKg,
  formatWeight,
  normalizeWeightUnit,
  roundWeight,
  type WeightUnit
} from '../../../../shared/units'
import { db } from '../index'
import { exerciseSets, exercises, users, workouts } from '../schema'

function num(v: string | number | null | undefined): number {
  if (v === null || v === undefined) return 0
  return typeof v === 'number' ? v : Number(v)
}

function asKind(value: string | null | undefined, name: string): ExerciseKind {
  if (value === 'cardio' || value === 'strength') return value
  return resolveExerciseKind(name)
}

/** Drop inline data-URL photos — they blow past Workers body limits and crash mobile tabs on finish. */
function sanitizePhotoUrl(url: string | null | undefined): string | null {
  if (!url) return null
  if (url.startsWith('data:')) return null
  return url
}

export async function getUserDisplayUnit(userId: string): Promise<WeightUnit> {
  const [row] = await db
    .select({ displayWeightUnit: users.displayWeightUnit })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1)
  return normalizeWeightUnit(row?.displayWeightUnit, 'kg')
}

export async function setUserDisplayUnit(userId: string, unit: WeightUnit): Promise<WeightUnit> {
  const [updated] = await db
    .update(users)
    .set({ displayWeightUnit: unit, updatedAt: new Date() })
    .where(eq(users.id, userId))
    .returning({ displayWeightUnit: users.displayWeightUnit })
  return normalizeWeightUnit(updated?.displayWeightUnit, unit)
}

export async function listUserWorkouts(userId: string, limit = 20): Promise<WorkoutSummary[]> {
  const rows = await db
    .select()
    .from(workouts)
    .where(eq(workouts.userId, userId))
    .orderBy(desc(workouts.startedAt))
    .limit(limit)

  const result: WorkoutSummary[] = []
  for (const w of rows) {
    const detail = await getWorkoutDetail(userId, w.id)
    if (detail) result.push(detail)
  }
  return result
}

export async function getWorkoutDetail(userId: string, workoutId: string): Promise<WorkoutSummary | null> {
  const [w] = await db
    .select()
    .from(workouts)
    .where(and(eq(workouts.id, workoutId), eq(workouts.userId, userId)))
    .limit(1)
  if (!w) return null

  const exRows = await db
    .select()
    .from(exercises)
    .where(and(eq(exercises.workoutId, workoutId), eq(exercises.userId, userId)))
    .orderBy(exercises.sortOrder)

  const mapped: WorkoutExercise[] = []
  for (const ex of exRows) {
    const setRows = await db
      .select()
      .from(exerciseSets)
      .where(and(eq(exerciseSets.exerciseId, ex.id), eq(exerciseSets.userId, userId)))
      .orderBy(exerciseSets.sortOrder)

    const kind = asKind(ex.kind, ex.name)
    mapped.push({
      id: ex.id,
      name: ex.name,
      kind,
      weight: num(ex.weightKg),
      weightUnit: normalizeWeightUnit(ex.weightUnit, 'kg'),
      durationSec: ex.durationSec,
      level: ex.level == null ? null : num(ex.level),
      photoUrl: sanitizePhotoUrl(ex.photoUrl),
      sortOrder: ex.sortOrder,
      sets: setRows.map((s) => ({ id: s.id, reps: s.reps, sortOrder: s.sortOrder }))
    })
  }

  return {
    id: w.id,
    startedAt: w.startedAt.toISOString(),
    finishedAt: w.finishedAt?.toISOString() ?? null,
    durationMs: w.durationMs,
    exerciseCount: mapped.length,
    volumeKg: Math.round(workoutVolumeKg(mapped)),
    exercises: mapped
  }
}

export async function createWorkout(
  userId: string,
  input: {
    startedAt: string
    finishedAt: string
    durationMs: number
    exercises: WorkoutExercise[]
  }
): Promise<WorkoutSummary> {
  const [w] = await db
    .insert(workouts)
    .values({
      userId,
      startedAt: new Date(input.startedAt),
      finishedAt: new Date(input.finishedAt),
      durationMs: input.durationMs
    })
    .returning()

  if (!w) throw new Error('Failed to create workout')

  for (let i = 0; i < input.exercises.length; i++) {
    const ex = input.exercises[i]!
    const kind = ex.kind === 'cardio' ? 'cardio' : resolveExerciseKind(ex.name)
    const unit = normalizeWeightUnit(ex.weightUnit, 'kg')
    const [created] = await db
      .insert(exercises)
      .values({
        workoutId: w.id,
        userId,
        name: ex.name,
        kind,
        weightKg: String(kind === 'cardio' ? 0 : ex.weight),
        weightUnit: unit,
        durationSec: kind === 'cardio' ? ex.durationSec ?? null : null,
        level:
          kind === 'cardio' && ex.level != null && !Number.isNaN(Number(ex.level))
            ? String(ex.level)
            : null,
        photoUrl: sanitizePhotoUrl(ex.photoUrl),
        sortOrder: i
      })
      .returning()

    if (!created) continue

    if (kind === 'strength' && ex.sets.length) {
      await db.insert(exerciseSets).values(
        ex.sets.map((s, j) => ({
          exerciseId: created.id,
          userId,
          reps: s.reps,
          sortOrder: j
        }))
      )
    }
  }

  const detail = await getWorkoutDetail(userId, w.id)
  if (!detail) throw new Error('Workout created but not found')
  return detail
}

export async function deleteWorkout(userId: string, workoutId: string): Promise<boolean> {
  const deleted = await db
    .delete(workouts)
    .where(and(eq(workouts.id, workoutId), eq(workouts.userId, userId)))
    .returning({ id: workouts.id })
  return deleted.length > 0
}

/**
 * Move a workout to a new date/time while preserving duration.
 * `whenIso` replaces finishedAt (or startedAt if unfinished); both timestamps shift by the same delta.
 */
export async function updateWorkoutWhen(
  userId: string,
  workoutId: string,
  whenIso: string
): Promise<WorkoutSummary | null> {
  const when = new Date(whenIso)
  if (Number.isNaN(when.getTime())) {
    throw new Error('Invalid date')
  }

  const [existing] = await db
    .select()
    .from(workouts)
    .where(and(eq(workouts.id, workoutId), eq(workouts.userId, userId)))
    .limit(1)
  if (!existing) return null

  const oldRef = existing.finishedAt ?? existing.startedAt
  const deltaMs = when.getTime() - oldRef.getTime()
  const startedAt = new Date(existing.startedAt.getTime() + deltaMs)
  const finishedAt = existing.finishedAt
    ? new Date(existing.finishedAt.getTime() + deltaMs)
    : when

  await db
    .update(workouts)
    .set({
      startedAt,
      finishedAt,
      updatedAt: new Date()
    })
    .where(and(eq(workouts.id, workoutId), eq(workouts.userId, userId)))

  return getWorkoutDetail(userId, workoutId)
}

export type ExerciseUpdateInput = {
  name?: string
  weight?: number
  weightUnit?: WeightUnit
  durationSec?: number | null
  level?: number | null
  /** When provided, replaces all sets for strength exercises */
  sets?: Array<{ reps: number; sortOrder?: number }>
}

/**
 * Patch a single exercise on a finished workout (name, weight, unit, sets, cardio fields).
 * Unit changes relabel the stored number — they do not convert kg↔lb.
 */
export async function updateWorkoutExercise(
  userId: string,
  workoutId: string,
  exerciseId: string,
  patch: ExerciseUpdateInput
): Promise<WorkoutSummary | null> {
  const [existing] = await db
    .select()
    .from(exercises)
    .where(
      and(
        eq(exercises.id, exerciseId),
        eq(exercises.workoutId, workoutId),
        eq(exercises.userId, userId)
      )
    )
    .limit(1)
  if (!existing) return null

  const nextName = patch.name !== undefined ? patch.name.trim() : existing.name
  if (!nextName) throw new Error('Name is required')

  const updates: Partial<typeof exercises.$inferInsert> = {}
  const nextKind =
    patch.name !== undefined ? resolveExerciseKind(nextName) : asKind(existing.kind, nextName)

  if (patch.name !== undefined) {
    updates.name = nextName
    updates.kind = nextKind
  }

  if (nextKind === 'strength') {
    if (patch.weight !== undefined) {
      if (Number.isNaN(Number(patch.weight)) || Number(patch.weight) < 0) {
        throw new Error('Weight must be a non-negative number')
      }
      updates.weightKg = String(patch.weight)
    }
    if (patch.weightUnit !== undefined) {
      updates.weightUnit = normalizeWeightUnit(patch.weightUnit, 'kg')
    }
  } else {
    if (patch.durationSec !== undefined) {
      const sec = patch.durationSec == null ? null : Math.round(Number(patch.durationSec))
      if (sec != null && (Number.isNaN(sec) || sec < 0)) {
        throw new Error('Duration must be a non-negative number of seconds')
      }
      updates.durationSec = sec
    }
    if (patch.level !== undefined) {
      if (patch.level == null) {
        updates.level = null
      } else {
        const lvl = Number(patch.level)
        if (Number.isNaN(lvl)) throw new Error('Level must be a number')
        updates.level = String(lvl)
      }
    }
  }

  if (Object.keys(updates).length) {
    await db
      .update(exercises)
      .set(updates)
      .where(
        and(
          eq(exercises.id, exerciseId),
          eq(exercises.workoutId, workoutId),
          eq(exercises.userId, userId)
        )
      )
  }

  if (patch.sets !== undefined && nextKind === 'strength') {
    const cleaned = patch.sets
      .map((s, i) => ({
        reps: Math.round(Number(s.reps)),
        sortOrder: s.sortOrder ?? i
      }))
      .filter((s) => s.reps > 0)
    if (!cleaned.length) throw new Error('Add at least one set with reps')

    await db
      .delete(exerciseSets)
      .where(and(eq(exerciseSets.exerciseId, exerciseId), eq(exerciseSets.userId, userId)))

    await db.insert(exerciseSets).values(
      cleaned.map((s, j) => ({
        exerciseId,
        userId,
        reps: s.reps,
        sortOrder: j
      }))
    )
  }

  await db
    .update(workouts)
    .set({ updatedAt: new Date() })
    .where(and(eq(workouts.id, workoutId), eq(workouts.userId, userId)))

  return getWorkoutDetail(userId, workoutId)
}

export async function getLastExerciseHint(
  userId: string,
  exerciseName: string
): Promise<LastExerciseHint | null> {
  const past = await listUserWorkouts(userId, 50)
  for (const w of past) {
    const match = w.exercises.find((e) => e.name.toLowerCase() === exerciseName.toLowerCase())
    if (match) {
      return {
        name: match.name,
        kind: match.kind,
        weight: match.weight,
        weightUnit: match.weightUnit,
        sets: match.sets.length,
        reps: match.sets.map((s) => s.reps),
        durationSec: match.durationSec ?? null,
        level: match.level ?? null
      }
    }
  }
  return null
}

export async function getInsights(userId: string): Promise<InsightsPayload | null> {
  const displayUnit = await getUserDisplayUnit(userId)
  const all = await listUserWorkouts(userId, 100)
  const workoutsDone = all.filter((w) => w.finishedAt && w.exercises.length > 0)
  if (workoutsDone.length < 2) return null

  const volumesKg = workoutsDone.map((w) => w.volumeKg).reverse()
  const volumes = volumesKg.map((v) => roundWeight(fromKg(v, displayUnit), 0))
  const totalVolumeKg = volumesKg.reduce((a, b) => a + b, 0)
  const half = Math.floor(volumesKg.length / 2)
  const older = volumesKg.slice(0, half)
  const recent = volumesKg.slice(half)
  const olderAvg = older.reduce((a, b) => a + b, 0) / (older.length || 1)
  const recentAvg = recent.reduce((a, b) => a + b, 0) / (recent.length || 1)
  const volumeChangePct = olderAvg > 0 ? Math.round(((recentAvg - olderAvg) / olderAvg) * 100) : 0

  const avgDurationMs =
    workoutsDone.reduce((a, w) => a + (w.durationMs || 0), 0) / workoutsDone.length

  let strongestLift: { name: string; weightKg: number } | null = null
  const progMap = new Map<string, { weightsKg: number[] }>()

  for (const w of [...workoutsDone].reverse()) {
    for (const ex of w.exercises) {
      if (ex.kind === 'cardio') continue
      const kg = convertWeight(ex.weight, ex.weightUnit, 'kg')
      if (kg <= 0) continue
      if (!strongestLift || kg > strongestLift.weightKg) {
        strongestLift = { name: ex.name, weightKg: kg }
      }
      const entry = progMap.get(ex.name) || { weightsKg: [] }
      entry.weightsKg.push(kg)
      progMap.set(ex.name, entry)
    }
  }

  const progression = [...progMap.entries()].map(([name, data]) => {
    const firstKg = data.weightsKg[0] || 0
    const lastKg = data.weightsKg[data.weightsKg.length - 1] || 0
    return {
      name,
      firstWeight: roundWeight(fromKg(firstKg, displayUnit)),
      lastWeight: roundWeight(fromKg(lastKg, displayUnit)),
      unit: displayUnit,
      sessions: data.weightsKg.length,
      improved: lastKg > firstKg
    }
  })

  const n = workoutsDone.length
  const firstVol = workoutsDone[workoutsDone.length - 1]!.volumeKg
  const lastVol = workoutsDone[0]!.volumeKg

  let story = `You've completed ${n} workouts and you're building real momentum. `
  if (volumeChangePct > 10) {
    story += `Your training volume has increased by ${volumeChangePct}% recently — that's serious progress. `
  } else if (volumeChangePct > 0) {
    story += `Your volume is steadily climbing. Consistency is paying off. `
  } else {
    story += `You're showing up consistently, which is the foundation of all progress. `
  }
  if (lastVol > firstVol && firstVol > 0) {
    story += `Compared to your earlier sessions, you're now moving ${Math.round(((lastVol - firstVol) / firstVol) * 100)}% more total weight. `
  }
  if (strongestLift) {
    story += `Your heaviest lift so far is ${strongestLift.name} at ${formatWeight(fromKg(strongestLift.weightKg, displayUnit), displayUnit)} — keep chasing new PRs!`
  }

  return {
    story,
    displayUnit,
    totalVolume: roundWeight(fromKg(totalVolumeKg, displayUnit), 0),
    volumeChangePct,
    avgDurationMs,
    strongestLift: strongestLift
      ? {
          name: strongestLift.name,
          weight: roundWeight(fromKg(strongestLift.weightKg, displayUnit)),
          unit: displayUnit
        }
      : null,
    workoutCount: n,
    volumes,
    progression
  }
}
