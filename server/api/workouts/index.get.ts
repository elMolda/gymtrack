import { requireUser } from '../../utils/auth'
import { listWorkoutSummaries } from '../../utils/db/queries/workouts'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const workouts = await listWorkoutSummaries(user.id, 50)
  return { workouts }
})
