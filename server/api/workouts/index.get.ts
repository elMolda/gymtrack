import { requireUser } from '../../utils/auth'
import { listUserWorkouts } from '../../utils/db/queries/workouts'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const workouts = await listUserWorkouts(user.id, 50)
  return { workouts }
})
