import { requireUser } from '../../utils/auth'
import { updateWorkoutWhen } from '../../utils/db/queries/workouts'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const id = getRouterParam(event, 'id')
  if (!id) throw createError({ statusCode: 400, statusMessage: 'Missing workout id' })

  const body = await readBody<{ when?: string }>(event)
  if (!body?.when || typeof body.when !== 'string') {
    throw createError({ statusCode: 400, statusMessage: 'when (ISO date) is required' })
  }

  const parsed = Date.parse(body.when)
  if (Number.isNaN(parsed)) {
    throw createError({ statusCode: 400, statusMessage: 'when must be a valid ISO date' })
  }

  try {
    const workout = await updateWorkoutWhen(user.id, id, new Date(parsed).toISOString())
    if (!workout) throw createError({ statusCode: 404, statusMessage: 'Workout not found' })
    return { workout }
  } catch (err) {
    if (err && typeof err === 'object' && 'statusCode' in err) throw err
    const message = err instanceof Error ? err.message : 'Failed to update workout'
    throw createError({ statusCode: 400, statusMessage: message })
  }
})
