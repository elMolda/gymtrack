import { requireUser } from '../../utils/auth'
import { createWorkout } from '../../utils/db/queries/workouts'
import type { WorkoutExercise } from '#shared/types'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readBody<{
    startedAt: string
    finishedAt: string
    durationMs: number
    exercises: WorkoutExercise[]
  }>(event)

  if (!body?.startedAt || !body?.finishedAt || !Array.isArray(body.exercises) || !body.exercises.length) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid workout payload' })
  }

  const workout = await createWorkout(user.id, {
    startedAt: body.startedAt,
    finishedAt: body.finishedAt,
    durationMs: body.durationMs || Date.parse(body.finishedAt) - Date.parse(body.startedAt),
    exercises: body.exercises
  })

  return { workout }
})
