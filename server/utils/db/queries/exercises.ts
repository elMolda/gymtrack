import { and, desc, eq, ilike, ne, sql } from 'drizzle-orm'
import {
  isMuscleGroupId,
  normalizeExerciseName,
  type MuscleGroupId
} from '../../../../shared/muscleGroup'
import { db } from '../index'
import { exerciseCatalog, exercises } from '../schema'

export type ExerciseSuggestion = {
  name: string
  source: 'history' | 'catalog'
}

/** Normalized name → muscle group from the seeded catalog. */
export async function getCatalogMuscleMap(): Promise<Map<string, MuscleGroupId>> {
  const rows = await db
    .select({
      nameNormalized: exerciseCatalog.nameNormalized,
      muscleGroup: exerciseCatalog.muscleGroup
    })
    .from(exerciseCatalog)

  const map = new Map<string, MuscleGroupId>()
  for (const row of rows) {
    const key = normalizeExerciseName(row.nameNormalized)
    if (!key) continue
    map.set(key, isMuscleGroupId(row.muscleGroup) ? row.muscleGroup : 'other')
  }
  return map
}

/**
 * Search seeded catalog + the user's past exercise names.
 * No external APIs — keeps Gemini quota untouched.
 */
export async function searchExercises(
  userId: string,
  query: string,
  limit = 20
): Promise<ExerciseSuggestion[]> {
  const q = query.trim()
  const pattern = q ? `%${q.replace(/[%_]/g, '')}%` : null
  const out: ExerciseSuggestion[] = []
  const seen = new Set<string>()

  function push(name: string, source: ExerciseSuggestion['source']) {
    const key = name.trim().toLowerCase()
    if (!key || seen.has(key)) return
    seen.add(key)
    out.push({ name: name.trim(), source })
  }

  // Recent / frequent names the user already logged
  if (pattern) {
    const history = await db
      .selectDistinct({ name: exercises.name })
      .from(exercises)
      .where(and(eq(exercises.userId, userId), ilike(exercises.name, pattern), ne(exercises.name, '')))
      .orderBy(exercises.name)
      .limit(limit)

    for (const row of history) push(row.name, 'history')
  } else {
    const history = await db
      .select({ name: exercises.name, n: sql<number>`count(*)::int` })
      .from(exercises)
      .where(and(eq(exercises.userId, userId), ne(exercises.name, '')))
      .groupBy(exercises.name)
      .orderBy(desc(sql`count(*)`))
      .limit(8)

    for (const row of history) push(row.name, 'history')
  }

  if (out.length >= limit) return out.slice(0, limit)

  const remaining = limit - out.length
  const catalog = pattern
    ? await db
        .select({ name: exerciseCatalog.name })
        .from(exerciseCatalog)
        .where(ilike(exerciseCatalog.name, pattern))
        .orderBy(exerciseCatalog.name)
        .limit(remaining)
    : await db
        .select({ name: exerciseCatalog.name })
        .from(exerciseCatalog)
        .orderBy(exerciseCatalog.name)
        .limit(remaining)

  for (const row of catalog) push(row.name, 'catalog')

  return out.slice(0, limit)
}
