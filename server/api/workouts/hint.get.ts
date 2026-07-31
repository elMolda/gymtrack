import { requireUser } from '../../utils/auth'
import { getLastExerciseHint } from '../../utils/db/queries/workouts'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const name = getQuery(event).name
  if (!name || typeof name !== 'string') {
    throw createError({ statusCode: 400, statusMessage: 'name is required' })
  }
  const hint = await getLastExerciseHint(user.id, name)
  return { hint }
})
