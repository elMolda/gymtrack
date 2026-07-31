import type { H3Event } from 'h3'
import { getPrivateEnv } from './env'
import { createGeminiVisionProvider } from '../internal/vision/providers/gemini'
import { createMockVisionProvider } from '../internal/vision/providers/mock'
import type { VisionProvider } from '../internal/vision/types'

export type {
  EquipmentDetection,
  WeightDetection,
  VisionImageInput,
  VisionProvider
} from '../internal/vision/types'

/**
 * Resolve the vision provider behind a stable facade.
 * VISION_PROVIDER=auto|gemini|mock (default auto).
 */
export function getVisionProvider(event?: H3Event): VisionProvider {
  const mode = (getPrivateEnv(event, 'VISION_PROVIDER') || 'auto').toLowerCase()
  const geminiKey = getPrivateEnv(event, 'GEMINI_API_KEY')
  const model = getPrivateEnv(event, 'GEMINI_MODEL') || 'gemini-flash-latest'

  if (mode === 'mock') return createMockVisionProvider()
  if (mode === 'gemini') {
    if (!geminiKey) throw new Error('GEMINI_API_KEY is required when VISION_PROVIDER=gemini')
    return createGeminiVisionProvider(geminiKey, model)
  }

  if (geminiKey) return createGeminiVisionProvider(geminiKey, model)
  return createMockVisionProvider()
}
