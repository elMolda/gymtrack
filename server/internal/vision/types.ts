import type { WeightUnit } from '../../../shared/units'

/**
 * Provider-agnostic vision / OCR contract.
 * Swap Gemini Flash, Workers AI, or a mock without touching app routes.
 */

export type EquipmentDetection = {
  exerciseName: string
  /** null when weights are not visible in the photo */
  weight: number | null
  /** Unit read from the machine/plates when weight is present */
  weightUnit: WeightUnit | null
  hasWeight: boolean
  confidence: number
  provider: string
}

export type WeightDetection = {
  weight: number
  weightUnit: WeightUnit
  confidence: number
  provider: string
}

export type VisionImageInput = {
  /** Raw base64 (no data: prefix) or data URL */
  imageBase64: string
  mimeType?: string
}

export interface VisionProvider {
  readonly name: string
  detectEquipment(input: VisionImageInput): Promise<EquipmentDetection>
  detectWeight(input: VisionImageInput): Promise<WeightDetection>
}
