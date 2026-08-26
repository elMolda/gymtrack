import { requireUser } from '../../../utils/auth'
import { addWorkoutExercise } from '../../../utils/db/queries/workouts'
import type { WorkoutExercise } from '#shared/types'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const workoutId = getRouterParam(event, 'id')
  if (!workoutId) throw createError({ statusCode: 400, statusMessage: 'Missing workout id' })

  const body = await readBody<WorkoutExercise>(event)
  if (!body?.name || typeof body.name !== 'string') {
    throw createError({ statusCode: 400, statusMessage: 'Exercise name is required' })
  }

  try {
    const workout = await addWorkoutExercise(user.id, workoutId, body)
    if (!workout) throw createError({ statusCode: 404, statusMessage: 'Workout not found' })
    return { workout }
  } catch (err) {
    if (err && typeof err === 'object' && 'statusCode' in err) throw err
    const message = err instanceof Error ? err.message : 'Failed to add exercise'
    throw createError({ statusCode: 400, statusMessage: message })
  }
})
