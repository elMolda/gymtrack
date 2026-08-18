import { requireUser } from '../../../../utils/auth'
import { deleteWorkoutExercise } from '../../../../utils/db/queries/workouts'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const workoutId = getRouterParam(event, 'id')
  const exerciseId = getRouterParam(event, 'exerciseId')
  if (!workoutId || !exerciseId) {
    throw createError({ statusCode: 400, statusMessage: 'Missing workout or exercise id' })
  }

  const workout = await deleteWorkoutExercise(user.id, workoutId, exerciseId)
  if (!workout) throw createError({ statusCode: 404, statusMessage: 'Exercise not found' })
  return { workout }
})
