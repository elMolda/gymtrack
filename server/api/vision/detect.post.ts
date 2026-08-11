import { requireUser } from '../../utils/auth'
import { getVisionProvider } from '../../utils/vision'

/**
 * Detect exercise (and optional weight) from an equipment photo.
 * Provider is resolved server-side (Gemini, Workers AI, or mock).
 */
export default defineEventHandler(async (event) => {
  await requireUser(event)
  const body = await readBody<{
    imageBase64: string
    mimeType?: string
    mode?: 'equipment' | 'weight'
  }>(event)

  if (!body?.imageBase64) {
    throw createError({ statusCode: 400, statusMessage: 'imageBase64 is required' })
  }

  // Cap payload — full phone photos as data URLs can be huge
  if (body.imageBase64.length > 12_000_000) {
    throw createError({
      statusCode: 413,
      statusMessage: 'Image too large. Choose a smaller photo or compress it.'
    })
  }

  const vision = getVisionProvider(event)
  const mode = body.mode || 'equipment'

  try {
    if (mode === 'weight') {
      const result = await vision.detectWeight({
        imageBase64: body.imageBase64,
        mimeType: body.mimeType
      })
      return { mode, result }
    }

    const result = await vision.detectEquipment({
      imageBase64: body.imageBase64,
      mimeType: body.mimeType
    })
    return { mode, result }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Vision detection failed'
    console.error('[vision/detect]', { provider: vision.name, mode, message })
    throw createError({
      statusCode: 502,
      statusMessage: message.slice(0, 280)
    })
  }
})
