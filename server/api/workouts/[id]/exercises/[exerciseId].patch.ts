import { isWeightUnit } from '../../../../../shared/units'
import { requireUser } from '../../../../utils/auth'
import {
  updateWorkoutExercise,
  type ExerciseUpdateInput
} from '../../../../utils/db/queries/workouts'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const workoutId = getRouterParam(event, 'id')
  const exerciseId = getRouterParam(event, 'exerciseId')
  if (!workoutId || !exerciseId) {
    throw createError({ statusCode: 400, statusMessage: 'Missing workout or exercise id' })
  }

  const body = await readBody<ExerciseUpdateInput>(event)
  if (!body || typeof body !== 'object') {
    throw createError({ statusCode: 400, statusMessage: 'Invalid body' })
  }

  const patch: ExerciseUpdateInput = {}

  if (body.name !== undefined) {
    if (typeof body.name !== 'string' || !body.name.trim()) {
      throw createError({ statusCode: 400, statusMessage: 'name must be a non-empty string' })
    }
    patch.name = body.name.trim()
  }

  if (body.weight !== undefined) {
    const w = Number(body.weight)
    if (Number.isNaN(w) || w < 0) {
      throw createError({ statusCode: 400, statusMessage: 'weight must be a non-negative number' })
    }
    patch.weight = w
  }

  if (body.weightUnit !== undefined) {
    if (!isWeightUnit(body.weightUnit)) {
      throw createError({ statusCode: 400, statusMessage: 'weightUnit must be kg or lb' })
    }
    patch.weightUnit = body.weightUnit
  }

  if (body.durationSec !== undefined) {
    if (body.durationSec === null) {
      patch.durationSec = null
    } else {
      const sec = Number(body.durationSec)
      if (Number.isNaN(sec) || sec < 0) {
        throw createError({ statusCode: 400, statusMessage: 'durationSec must be non-negative' })
      }
      patch.durationSec = Math.round(sec)
    }
  }

  if (body.level !== undefined) {
    if (body.level === null) {
      patch.level = null
    } else {
      const lvl = Number(body.level)
      if (Number.isNaN(lvl)) {
        throw createError({ statusCode: 400, statusMessage: 'level must be a number' })
      }
      patch.level = lvl
    }
  }

  if (body.sets !== undefined) {
    if (!Array.isArray(body.sets)) {
      throw createError({ statusCode: 400, statusMessage: 'sets must be an array' })
    }
    patch.sets = body.sets.map((s, i) => ({
      reps: Number((s as { reps?: unknown }).reps),
      sortOrder: Number((s as { sortOrder?: unknown }).sortOrder ?? i)
    }))
  }

  if (!Object.keys(patch).length) {
    throw createError({ statusCode: 400, statusMessage: 'No fields to update' })
  }

  try {
    const workout = await updateWorkoutExercise(user.id, workoutId, exerciseId, patch)
    if (!workout) throw createError({ statusCode: 404, statusMessage: 'Exercise not found' })
    return { workout }
  } catch (err) {
    if (err && typeof err === 'object' && 'statusCode' in err) throw err
    const message = err instanceof Error ? err.message : 'Failed to update exercise'
    throw createError({ statusCode: 400, statusMessage: message })
  }
})
