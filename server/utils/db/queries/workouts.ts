import { and, desc, eq, inArray, sql } from 'drizzle-orm'
import type { ExerciseKind } from '../../../../shared/exerciseKind'
import { resolveExerciseKind } from '../../../../shared/exerciseKind'
import {
  MUSCLE_GROUP_LABELS,
  MUSCLE_GROUP_SHORT,
  resolveMuscleGroup,
  type MuscleGroupId
} from '../../../../shared/muscleGroup'
import type {
  InsightsExerciseProgress,
  InsightsMuscleGroup,
  InsightsPayload,
  InsightsStoryBeat,
  InsightsVolumePoint,
  LastExerciseHint,
  WorkoutExercise,
  WorkoutListItem,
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
import { getCatalogMuscleMap } from './exercises'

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

type ExerciseRow = typeof exercises.$inferSelect
type SetRow = typeof exerciseSets.$inferSelect

async function loadWorkoutRows(
  userId: string,
  options: { limit?: number; workoutId?: string } = {}
): Promise<WorkoutSummary[]> {
  const workoutRows = await db
    .select()
    .from(workouts)
    .where(
      options.workoutId
        ? and(eq(workouts.id, options.workoutId), eq(workouts.userId, userId))
        : eq(workouts.userId, userId)
    )
    .orderBy(desc(workouts.startedAt))
    .limit(options.limit ?? 100)

  if (!workoutRows.length) return []

  const workoutIds = workoutRows.map((w) => w.id)
  const exerciseRows = await db
    .select()
    .from(exercises)
    .where(and(eq(exercises.userId, userId), inArray(exercises.workoutId, workoutIds)))
    .orderBy(exercises.sortOrder)

  const exerciseIds = exerciseRows.map((ex) => ex.id)
  const setRows = exerciseIds.length
    ? await db
        .select()
        .from(exerciseSets)
        .where(and(eq(exerciseSets.userId, userId), inArray(exerciseSets.exerciseId, exerciseIds)))
        .orderBy(exerciseSets.sortOrder)
    : []

  const setsByExercise = new Map<string, SetRow[]>()
  for (const set of setRows) {
    const list = setsByExercise.get(set.exerciseId) || []
    list.push(set)
    setsByExercise.set(set.exerciseId, list)
  }

  const exercisesByWorkout = new Map<string, ExerciseRow[]>()
  for (const exercise of exerciseRows) {
    const list = exercisesByWorkout.get(exercise.workoutId) || []
    list.push(exercise)
    exercisesByWorkout.set(exercise.workoutId, list)
  }

  return workoutRows.map((w) => {
    const mapped: WorkoutExercise[] = (exercisesByWorkout.get(w.id) || []).map((ex) => ({
      id: ex.id,
      name: ex.name,
      kind: asKind(ex.kind, ex.name),
      weight: num(ex.weightKg),
      weightUnit: normalizeWeightUnit(ex.weightUnit, 'kg'),
      durationSec: ex.durationSec,
      level: ex.level == null ? null : num(ex.level),
      photoUrl: sanitizePhotoUrl(ex.photoUrl),
      sortOrder: ex.sortOrder,
      sets: (setsByExercise.get(ex.id) || []).map((s) => ({
        id: s.id,
        reps: s.reps,
        sortOrder: s.sortOrder
      }))
    }))

    return {
      id: w.id,
      startedAt: w.startedAt.toISOString(),
      finishedAt: w.finishedAt?.toISOString() ?? null,
      durationMs: w.durationMs,
      exerciseCount: mapped.length,
      volumeKg: Math.round(workoutVolumeKg(mapped)),
      exercises: mapped
    }
  })
}

export async function listUserWorkouts(userId: string, limit = 20): Promise<WorkoutSummary[]> {
  return loadWorkoutRows(userId, { limit })
}

export async function listInsightsWorkouts(userId: string, limit = 100): Promise<WorkoutSummary[]> {
  return loadWorkoutRows(userId, { limit })
}

/** Home history: one grouped query — no per-workout exercise/set payloads. */
export async function listWorkoutSummaries(userId: string, limit = 50): Promise<WorkoutListItem[]> {
  const lbPerKg = 2.2046226218
  const rows = await db
    .select({
      id: workouts.id,
      startedAt: workouts.startedAt,
      finishedAt: workouts.finishedAt,
      durationMs: workouts.durationMs,
      exerciseCount: sql<number>`coalesce(count(distinct ${exercises.id}), 0)::int`,
      volumeKg: sql<number>`coalesce(sum(
        case
          when ${exercises.kind} = 'cardio' then 0
          when ${exerciseSets.reps} is null then 0
          when ${exercises.weightUnit} = 'lb' then (${exerciseSets.reps}::numeric * ${exercises.weightKg}::numeric / ${sql.raw(String(lbPerKg))})
          else (${exerciseSets.reps}::numeric * ${exercises.weightKg}::numeric)
        end
      ), 0)`
    })
    .from(workouts)
    .leftJoin(exercises, and(eq(exercises.workoutId, workouts.id), eq(exercises.userId, userId)))
    .leftJoin(exerciseSets, and(eq(exerciseSets.exerciseId, exercises.id), eq(exerciseSets.userId, userId)))
    .where(eq(workouts.userId, userId))
    .groupBy(workouts.id)
    .orderBy(desc(workouts.startedAt))
    .limit(limit)

  return rows.map((w) => ({
    id: w.id,
    startedAt: w.startedAt.toISOString(),
    finishedAt: w.finishedAt?.toISOString() ?? null,
    durationMs: w.durationMs,
    exerciseCount: Number(w.exerciseCount) || 0,
    volumeKg: Math.round(num(w.volumeKg))
  }))
}

export async function getWorkoutDetail(userId: string, workoutId: string): Promise<WorkoutSummary | null> {
  const [workout] = await loadWorkoutRows(userId, { workoutId, limit: 1 })
  return workout || null
}

async function insertExerciseRows(
  userId: string,
  workoutId: string,
  items: WorkoutExercise[],
  startSort = 0
) {
  for (let i = 0; i < items.length; i++) {
    const ex = items[i]!
    const name = ex.name?.trim()
    if (!name) throw new Error('Exercise name is required')
    const kind = ex.kind === 'cardio' ? 'cardio' : resolveExerciseKind(name)
    const unit = normalizeWeightUnit(ex.weightUnit, 'kg')
    const [created] = await db
      .insert(exercises)
      .values({
        workoutId,
        userId,
        name,
        kind,
        weightKg: String(kind === 'cardio' ? 0 : ex.weight),
        weightUnit: unit,
        durationSec: kind === 'cardio' ? ex.durationSec ?? null : null,
        level:
          kind === 'cardio' && ex.level != null && !Number.isNaN(Number(ex.level))
            ? String(ex.level)
            : null,
        photoUrl: sanitizePhotoUrl(ex.photoUrl),
        sortOrder: startSort + i
      })
      .returning()

    if (!created) continue

    if (kind === 'strength' && ex.sets.length) {
      const sets = ex.sets
        .map((s, j) => ({
          exerciseId: created.id,
          userId,
          reps: Math.round(Number(s.reps)),
          sortOrder: j
        }))
        .filter((s) => s.reps > 0)
      if (!sets.length) throw new Error('Add at least one set with reps')
      await db.insert(exerciseSets).values(sets)
    }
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

  await insertExerciseRows(userId, w.id, input.exercises)

  const detail = await getWorkoutDetail(userId, w.id)
  if (!detail) throw new Error('Workout created but not found')
  return detail
}

export async function addWorkoutExercise(
  userId: string,
  workoutId: string,
  exercise: WorkoutExercise
): Promise<WorkoutSummary | null> {
  const [existing] = await db
    .select({ id: workouts.id })
    .from(workouts)
    .where(and(eq(workouts.id, workoutId), eq(workouts.userId, userId)))
    .limit(1)
  if (!existing) return null

  const [maxRow] = await db
    .select({ sortOrder: exercises.sortOrder })
    .from(exercises)
    .where(and(eq(exercises.workoutId, workoutId), eq(exercises.userId, userId)))
    .orderBy(desc(exercises.sortOrder))
    .limit(1)

  await insertExerciseRows(userId, workoutId, [exercise], (maxRow?.sortOrder ?? -1) + 1)

  await db
    .update(workouts)
    .set({ updatedAt: new Date() })
    .where(and(eq(workouts.id, workoutId), eq(workouts.userId, userId)))

  return getWorkoutDetail(userId, workoutId)
}

/** Re-finish a saved workout (resume flow): timestamps + replace exercises. */
export async function completeSavedWorkout(
  userId: string,
  workoutId: string,
  input: {
    finishedAt: string
    durationMs: number
    exercises: WorkoutExercise[]
  }
): Promise<WorkoutSummary | null> {
  if (!input.exercises.length) throw new Error('Add at least one exercise first')

  const [existing] = await db
    .select({ id: workouts.id })
    .from(workouts)
    .where(and(eq(workouts.id, workoutId), eq(workouts.userId, userId)))
    .limit(1)
  if (!existing) return null

  const finishedAt = new Date(input.finishedAt)
  if (Number.isNaN(finishedAt.getTime())) throw new Error('Invalid finish time')
  const durationMs = Math.max(0, Math.round(Number(input.durationMs)))
  if (Number.isNaN(durationMs)) throw new Error('Invalid duration')

  await db
    .delete(exercises)
    .where(and(eq(exercises.workoutId, workoutId), eq(exercises.userId, userId)))

  await insertExerciseRows(userId, workoutId, input.exercises)

  await db
    .update(workouts)
    .set({
      finishedAt,
      durationMs,
      updatedAt: new Date()
    })
    .where(and(eq(workouts.id, workoutId), eq(workouts.userId, userId)))

  return getWorkoutDetail(userId, workoutId)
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

export async function deleteWorkoutExercise(
  userId: string,
  workoutId: string,
  exerciseId: string
): Promise<WorkoutSummary | null> {
  const deleted = await db
    .delete(exercises)
    .where(
      and(
        eq(exercises.id, exerciseId),
        eq(exercises.workoutId, workoutId),
        eq(exercises.userId, userId)
      )
    )
    .returning({ id: exercises.id })
  if (!deleted.length) return null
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

function dayStartMs(d: Date): number {
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
}

function daysBetween(later: Date, earlier: Date): number {
  return Math.floor((dayStartMs(later) - dayStartMs(earlier)) / 86_400_000)
}

function formatChartLabel(iso: string): string {
  const d = new Date(iso)
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
}

function median(values: number[]): number {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1]! + sorted[mid]!) / 2
  }
  return sorted[mid]!
}

function buildStory(input: {
  displayUnit: WeightUnit
  workoutsLast7: number
  workoutsPrior7: number
  pr: { name: string; delta: number; weight: number } | null
  bestGroup: InsightsMuscleGroup | null
  neglected: InsightsMuscleGroup | null
  lastVsUsual: number | null
  workoutCount: number
  heaviest: { name: string; weight: number } | null
}): InsightsPayload['story'] {
  const candidates: Array<{ score: number; headline: string; beat: InsightsStoryBeat }> = []

  if (input.pr && input.pr.delta > 0) {
    candidates.push({
      score: 100,
      headline: `New heaviest: ${input.pr.name} ${formatWeight(input.pr.weight, input.displayUnit)}`,
      beat: {
        label: 'New PR this week',
        detail: `${input.pr.name} up ${formatWeight(input.pr.delta, input.displayUnit)} from your previous best`
      }
    })
  }

  if (input.bestGroup && input.bestGroup.improved && input.bestGroup.sessions >= 2) {
    const topEx = input.bestGroup.exercises.find((e) => e.improved) || input.bestGroup.exercises[0]
    const plural = ['legs', 'shoulders', 'arms'].includes(input.bestGroup.id)
    const verb = plural ? 'are' : 'is'
    const gain =
      topEx && topEx.metric === 'weight'
        ? ` — ${topEx.name} +${formatWeight(topEx.lastWeight - topEx.firstWeight, input.displayUnit)}`
        : topEx
          ? ` — ${topEx.name} +${topEx.lastWeight - topEx.firstWeight} min`
          : ''
    candidates.push({
      score: 90,
      headline: `${input.bestGroup.label} ${verb} moving${gain}`,
      beat: {
        label: 'Best group lately',
        detail: `${input.bestGroup.label} ${input.bestGroup.first} → ${input.bestGroup.last} ${input.bestGroup.id === 'cardio' ? 'min' : input.displayUnit} over ${input.bestGroup.sessions} sessions${topEx ? ` (${topEx.name})` : ''}`
      }
    })
  }

  if (input.workoutsLast7 > 0) {
    const prior = input.workoutsPrior7
    const detail =
      prior === 0
        ? 'No sessions in the prior 7 days — strong start'
        : input.workoutsLast7 > prior
          ? `Up from ${prior} in the prior 7 days`
          : input.workoutsLast7 === prior
            ? `Same pace as the prior 7 days`
            : `Down from ${prior} in the prior 7 days`
    candidates.push({
      score: input.workoutsLast7 > prior ? 80 : 55,
      headline: `${input.workoutsLast7} workout${input.workoutsLast7 === 1 ? '' : 's'} in the last 7 days`,
      beat: {
        label: `${input.workoutsLast7} workout${input.workoutsLast7 === 1 ? '' : 's'} · last 7 days`,
        detail
      }
    })
  }

  if (input.neglected && input.neglected.daysSinceLast != null && input.neglected.daysSinceLast >= 14) {
    const lastEx = input.neglected.exercises[0]?.name
    candidates.push({
      score: 70,
      headline: `${input.neglected.label} has gone quiet`,
      beat: {
        label: `${input.neglected.label} is quiet`,
        detail: `No ${input.neglected.label.toLowerCase()} work in ${input.neglected.daysSinceLast} days${lastEx ? ` — last was ${lastEx}` : ''}`,
        warn: true
      }
    })
  }

  if (input.lastVsUsual != null && Math.abs(input.lastVsUsual) >= 5) {
    const up = input.lastVsUsual > 0
    candidates.push({
      score: 60,
      headline: up
        ? `Last session was ${input.lastVsUsual}% above your usual`
        : `Last session was ${Math.abs(input.lastVsUsual)}% below your usual`,
      beat: {
        label: 'Last session vs usual',
        detail: 'Usual = average volume of your previous 4 sessions'
      }
    })
  }

  if (!candidates.length) {
    const lift = input.heaviest
      ? `Heaviest lift: ${input.heaviest.name} at ${formatWeight(input.heaviest.weight, input.displayUnit)}`
      : `${input.workoutCount} workouts logged`
    return {
      headline: lift,
      beats: [
        {
          label: `${input.workoutCount} workouts`,
          detail: 'Keep logging — more specific signals unlock as you train'
        }
      ]
    }
  }

  candidates.sort((a, b) => b.score - a.score)
  const headline = candidates[0]!.headline
  const beats = candidates.slice(0, 3).map((c) => c.beat)
  // Deduplicate if headline beat already covered — keep distinct labels
  const seen = new Set<string>()
  const uniqueBeats: InsightsStoryBeat[] = []
  for (const b of beats) {
    if (seen.has(b.label)) continue
    seen.add(b.label)
    uniqueBeats.push(b)
  }
  return { headline, beats: uniqueBeats }
}

export async function getInsights(userId: string): Promise<InsightsPayload | null> {
  const displayUnit = await getUserDisplayUnit(userId)
  let catalog = new Map<string, MuscleGroupId>()
  try {
    catalog = await getCatalogMuscleMap()
  } catch {
    // Catalog / muscle_group column may be unavailable until migrate + seed
  }
  const all = await listInsightsWorkouts(userId, 100)
  const workoutsDone = all.filter((w) => w.finishedAt && w.exercises.length > 0)
  if (workoutsDone.length < 2) return null

  // Chronological oldest → newest
  const chrono = [...workoutsDone].reverse()
  const now = new Date()

  // --- Relative volume (last 12 sessions) ---
  const volumeWindow = chrono.slice(-12)
  const volumeKgSeries = volumeWindow.map((w) => w.volumeKg)
  const baselineKg = median(volumeKgSeries.filter((v) => v > 0)) || median(volumeKgSeries) || 1
  const volumes: InsightsVolumePoint[] = volumeWindow.map((w) => {
    const value = roundWeight(fromKg(w.volumeKg, displayUnit), 0)
    const relative = baselineKg > 0 ? Math.round((w.volumeKg / baselineKg) * 100) : 100
    const iso = w.finishedAt || w.startedAt
    return {
      date: iso,
      label: formatChartLabel(iso),
      value,
      relative
    }
  })

  // Snapshot: workouts last 7 / prior 7
  let workoutsLast7Days = 0
  let workoutsPrior7Days = 0
  for (const w of workoutsDone) {
    const when = new Date(w.finishedAt || w.startedAt)
    const days = daysBetween(now, when)
    if (days < 7) workoutsLast7Days++
    else if (days < 14) workoutsPrior7Days++
  }

  // Last session vs usual (avg of previous 4)
  let lastSessionVsUsualPct: number | null = null
  if (chrono.length >= 2) {
    const last = chrono[chrono.length - 1]!
    const prior = chrono.slice(-5, -1)
    if (prior.length > 0) {
      const usual = prior.reduce((a, w) => a + w.volumeKg, 0) / prior.length
      if (usual > 0) {
        lastSessionVsUsualPct = Math.round(((last.volumeKg - usual) / usual) * 100)
      }
    }
  }

  // Per-exercise weight history + PR detection
  type ExHist = {
    name: string
    kind: ExerciseKind
    group: MuscleGroupId
    weightsKg: number[]
    dates: string[]
    durations: number[]
  }
  const progMap = new Map<string, ExHist>()
  let heaviest: { name: string; weightKg: number } | null = null

  for (const w of chrono) {
    const when = w.finishedAt || w.startedAt
    for (const ex of w.exercises) {
      const group = resolveMuscleGroup(ex.name, catalog)
      const key = ex.name
      const entry =
        progMap.get(key) ||
        ({
          name: ex.name,
          kind: ex.kind,
          group,
          weightsKg: [],
          dates: [],
          durations: []
        } satisfies ExHist)

      if (ex.kind === 'cardio') {
        const dur = ex.durationSec || 0
        if (dur > 0) {
          entry.durations.push(dur)
          entry.dates.push(when)
        }
      } else {
        const kg = convertWeight(ex.weight, ex.weightUnit, 'kg')
        if (kg > 0) {
          entry.weightsKg.push(kg)
          entry.dates.push(when)
          if (!heaviest || kg > heaviest.weightKg) {
            heaviest = { name: ex.name, weightKg: kg }
          }
        }
      }
      progMap.set(key, entry)
    }
  }

  // PR in last 7 days: last weight for an exercise in last 7 days exceeds all prior sessions
  let recentPr: { name: string; delta: number; weight: number } | null = null
  for (const entry of progMap.values()) {
    if (entry.weightsKg.length < 2) continue
    const lastKg = entry.weightsKg[entry.weightsKg.length - 1]!
    const lastDate = entry.dates[entry.dates.length - 1]!
    if (daysBetween(now, new Date(lastDate)) >= 7) continue
    const priorMax = Math.max(...entry.weightsKg.slice(0, -1))
    if (lastKg > priorMax + 0.25) {
      const deltaDisp = roundWeight(fromKg(lastKg - priorMax, displayUnit))
      const weightDisp = roundWeight(fromKg(lastKg, displayUnit))
      if (!recentPr || lastKg - priorMax > convertWeight(recentPr.delta, displayUnit, 'kg')) {
        recentPr = { name: entry.name, delta: deltaDisp, weight: weightDisp }
      }
    }
  }

  // Muscle group aggregation
  type GroupAgg = {
    id: MuscleGroupId
    sessionLoadsKg: number[] // representative load per session (strength)
    sessionDates: string[]
    exercises: Map<string, ExHist>
  }
  const groupMap = new Map<MuscleGroupId, GroupAgg>()

  for (const w of chrono) {
    const when = w.finishedAt || w.startedAt
    const perGroupMax = new Map<MuscleGroupId, number>()
    for (const ex of w.exercises) {
      const group = resolveMuscleGroup(ex.name, catalog)
      if (ex.kind === 'cardio') {
        const dur = ex.durationSec || 0
        if (dur <= 0) continue
        // Store duration seconds as "load" for cardio-only tracking via separate path
        const prev = perGroupMax.get(group) || 0
        // For cardio group use duration; encode as negative sentinel? Better: only strength for spark weight
        if (group === 'cardio') {
          perGroupMax.set(group, Math.max(prev, dur))
        }
        continue
      }
      const kg = convertWeight(ex.weight, ex.weightUnit, 'kg')
      if (kg <= 0) continue
      perGroupMax.set(group, Math.max(perGroupMax.get(group) || 0, kg))
    }
    for (const [group, load] of perGroupMax) {
      const agg =
        groupMap.get(group) ||
        ({
          id: group,
          sessionLoadsKg: [],
          sessionDates: [],
          exercises: new Map()
        } satisfies GroupAgg)
      agg.sessionLoadsKg.push(load)
      agg.sessionDates.push(when)
      groupMap.set(group, agg)
    }
  }

  for (const entry of progMap.values()) {
    const agg =
      groupMap.get(entry.group) ||
      ({
        id: entry.group,
        sessionLoadsKg: [],
        sessionDates: [],
        exercises: new Map()
      } satisfies GroupAgg)
    agg.exercises.set(entry.name, entry)
    groupMap.set(entry.group, agg)
  }

  const muscleGroups: InsightsMuscleGroup[] = []

  for (const agg of groupMap.values()) {
    const exercisesList: InsightsExerciseProgress[] = []
    for (const ex of agg.exercises.values()) {
      if (ex.kind === 'cardio') {
        if (ex.durations.length < 1) continue
        const firstSec = ex.durations[0]!
        const lastSec = ex.durations[ex.durations.length - 1]!
        const firstMin = Math.round(firstSec / 60)
        const lastMin = Math.round(lastSec / 60)
        const changePct =
          firstSec > 0 ? Math.round(((lastSec - firstSec) / firstSec) * 100) : 0
        exercisesList.push({
          name: ex.name,
          firstWeight: firstMin,
          lastWeight: lastMin,
          unit: displayUnit,
          metric: 'minutes',
          sessions: ex.durations.length,
          improved: lastSec > firstSec,
          changePct
        })
        continue
      }
      if (ex.weightsKg.length < 1) continue
      const firstKg = ex.weightsKg[0]!
      const lastKg = ex.weightsKg[ex.weightsKg.length - 1]!
      const firstWeight = roundWeight(fromKg(firstKg, displayUnit))
      const lastWeight = roundWeight(fromKg(lastKg, displayUnit))
      const changePct = firstKg > 0 ? Math.round(((lastKg - firstKg) / firstKg) * 100) : 0
      exercisesList.push({
        name: ex.name,
        firstWeight,
        lastWeight,
        unit: displayUnit,
        metric: 'weight',
        sessions: ex.weightsKg.length,
        improved: lastKg > firstKg,
        changePct
      })
    }

    exercisesList.sort((a, b) => {
      if (a.improved !== b.improved) return a.improved ? -1 : 1
      return b.sessions - a.sessions
    })

    const isCardioGroup = agg.id === 'cardio'
    const loads = agg.sessionLoadsKg
    const spark = loads.map((v) =>
      isCardioGroup ? Math.round(v / 60) : roundWeight(fromKg(v, displayUnit))
    )
    const first = spark[0] || 0
    const last = spark[spark.length - 1] || 0
    const sessions = loads.length
    const improved = sessions >= 2 && last > first
    const lastDate = agg.sessionDates[agg.sessionDates.length - 1]
    const daysSinceLast = lastDate ? daysBetween(now, new Date(lastDate)) : null
    const quiet = daysSinceLast != null && daysSinceLast >= 14

    let badge: InsightsMuscleGroup['badge'] = 'stable'
    if (quiet) badge = 'quiet'
    else if (improved) badge = 'up'

    const unitLabel = isCardioGroup ? 'min' : displayUnit
    let meta: string
    if (quiet && daysSinceLast != null) {
      meta = `Last trained ${daysSinceLast} days ago`
    } else if (sessions >= 1) {
      meta = `${first} → ${last} ${unitLabel} · ${sessions} session${sessions === 1 ? '' : 's'}`
    } else {
      meta = 'No recent data'
    }

    // Skip empty groups
    if (!exercisesList.length && !sessions) continue

    muscleGroups.push({
      id: agg.id,
      label: MUSCLE_GROUP_LABELS[agg.id],
      short: MUSCLE_GROUP_SHORT[agg.id],
      first,
      last,
      unit: displayUnit,
      sessions,
      improved,
      quiet,
      daysSinceLast,
      spark: spark.length ? spark : [0],
      meta,
      badge,
      exercises: exercisesList
    })
  }

  muscleGroups.sort((a, b) => {
    if (a.quiet !== b.quiet) return a.quiet ? 1 : -1
    if (a.improved !== b.improved) return a.improved ? -1 : 1
    const aGain = a.last - a.first
    const bGain = b.last - b.first
    if (aGain !== bGain) return bGain - aGain
    return b.sessions - a.sessions
  })

  const bestGroup =
    muscleGroups.find((g) => g.improved && !g.quiet && g.sessions >= 2) || null
  const neglected =
    muscleGroups.find((g) => g.quiet && g.sessions >= 1 && g.id !== 'other') || null

  const story = buildStory({
    displayUnit,
    workoutsLast7: workoutsLast7Days,
    workoutsPrior7: workoutsPrior7Days,
    pr: recentPr,
    bestGroup,
    neglected,
    lastVsUsual: lastSessionVsUsualPct,
    workoutCount: workoutsDone.length,
    heaviest: heaviest
      ? {
          name: heaviest.name,
          weight: roundWeight(fromKg(heaviest.weightKg, displayUnit))
        }
      : null
  })

  return {
    story,
    displayUnit,
    snapshot: {
      workoutsLast7Days,
      workoutsPrior7Days,
      lastSessionVsUsualPct,
      heaviestLift: heaviest
        ? {
            name: heaviest.name,
            weight: roundWeight(fromKg(heaviest.weightKg, displayUnit)),
            unit: displayUnit
          }
        : null,
      strongestGroup: bestGroup ? { id: bestGroup.id, label: bestGroup.label } : null
    },
    volumes,
    muscleGroups
  }
}
