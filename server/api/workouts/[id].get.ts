import { requireUser } from '../../utils/auth'
import { getWorkoutDetail } from '../../utils/db/queries/workouts'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const id = getRouterParam(event, 'id')
  if (!id) throw createError({ statusCode: 400, statusMessage: 'Missing id' })

  const workout = await getWorkoutDetail(user.id, id)
  if (!workout) throw createError({ statusCode: 404, statusMessage: 'Not found' })
  return { workout }
})
