import { isWeightUnit } from '../../../shared/units'
import { requireUser } from '../../utils/auth'
import { setUserDisplayUnit } from '../../utils/db/queries/workouts'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readBody<{ displayWeightUnit?: string }>(event)

  if (!isWeightUnit(body?.displayWeightUnit)) {
    throw createError({ statusCode: 400, statusMessage: 'displayWeightUnit must be kg or lb' })
  }

  const displayWeightUnit = await setUserDisplayUnit(user.id, body.displayWeightUnit)
  return { displayWeightUnit }
})
