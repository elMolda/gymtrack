import { requireUser } from '../../utils/auth'
import { getInsights } from '../../utils/db/queries/workouts'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const insights = await getInsights(user.id)
  return { insights }
})
