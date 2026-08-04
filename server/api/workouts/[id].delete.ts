import { requireUser } from '../../utils/auth'
import { deleteWorkout } from '../../utils/db/queries/workouts'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const id = getRouterParam(event, 'id')
  if (!id) throw createError({ statusCode: 400, statusMessage: 'Missing workout id' })

  const deleted = await deleteWorkout(user.id, id)
  if (!deleted) throw createError({ statusCode: 404, statusMessage: 'Workout not found' })

  return { ok: true }
})
