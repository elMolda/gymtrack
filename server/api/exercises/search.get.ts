import { requireUser } from '../../utils/auth'
import { searchExercises } from '../../utils/db/queries/exercises'

/** Local catalog + user history autocomplete. No Gemini / external APIs. */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const q = String(getQuery(event).q || '')
  const limit = Math.min(Number(getQuery(event).limit) || 20, 40)
  const results = await searchExercises(user.id, q, limit)
  return { results }
})
