import { requireUser } from '../../utils/auth'
import { completeSavedWorkout, updateWorkoutWhen } from '../../utils/db/queries/workouts'
import type { WorkoutExercise } from '#shared/types'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const id = getRouterParam(event, 'id')
  if (!id) throw createError({ statusCode: 400, statusMessage: 'Missing workout id' })

  const body = await readBody<{
    when?: string
    finish?: {
      finishedAt: string
      durationMs: number
      exercises: WorkoutExercise[]
    }
  }>(event)

  const hasWhen = Boolean(body?.when)
  const hasFinish = Boolean(body?.finish)
  if (hasWhen === hasFinish) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Provide when (ISO date) or finish, not both'
    })
  }

  try {
    if (body?.finish) {
      if (!body.finish.finishedAt || !Array.isArray(body.finish.exercises)) {
        throw createError({ statusCode: 400, statusMessage: 'Invalid finish payload' })
      }
      const workout = await completeSavedWorkout(user.id, id, {
        finishedAt: body.finish.finishedAt,
        durationMs: body.finish.durationMs,
        exercises: body.finish.exercises
      })
      if (!workout) throw createError({ statusCode: 404, statusMessage: 'Workout not found' })
      return { workout }
    }

    if (!body?.when || typeof body.when !== 'string') {
      throw createError({ statusCode: 400, statusMessage: 'when (ISO date) is required' })
    }

    const parsed = Date.parse(body.when)
    if (Number.isNaN(parsed)) {
      throw createError({ statusCode: 400, statusMessage: 'when must be a valid ISO date' })
    }

    const workout = await updateWorkoutWhen(user.id, id, new Date(parsed).toISOString())
    if (!workout) throw createError({ statusCode: 404, statusMessage: 'Workout not found' })
    return { workout }
  } catch (err) {
    if (err && typeof err === 'object' && 'statusCode' in err) throw err
    const message = err instanceof Error ? err.message : 'Failed to update workout'
    throw createError({ statusCode: 400, statusMessage: message })
  }
})
