import { normalizeWeightUnit, type WeightUnit } from '../../../shared/units'

export const EQUIPMENT_PROMPT = `You are a gym equipment vision assistant. Look at this photo of gym equipment/machine.
Return JSON only with keys:
- exerciseName (string, common English exercise name)
- weight (number or null if weight plates/stack/pin not clearly visible)
- weightUnit ("kg" or "lb", or null if weight is null — use the unit printed on the machine/plates, not assumed)
- hasWeight (boolean — false for cardio machines without loadable weight)
- confidence (0-1)
Do not include icons or emoji.`

export const WEIGHT_PROMPT = `You are a gym weight OCR assistant. Read the weight shown on plates or the stack pin.
Return JSON only with keys:
- weight (number)
- weightUnit ("kg" or "lb" — use the unit printed on the equipment if visible; if only a number is shown with no unit mark, prefer "lb" for plate-loaded machines in the US style and "kg" for metric stack labels when you can tell, otherwise "kg")
- confidence (0-1)
Do not include icons or emoji.`

export function stripDataUrl(imageBase64: string): { data: string; mime: string; dataUrl: string } {
  const match = /^data:([^;]+);base64,(.+)$/.exec(imageBase64)
  if (match) {
    return { mime: match[1]!, data: match[2]!, dataUrl: imageBase64 }
  }
  const mime = 'image/jpeg'
  return { mime, data: imageBase64, dataUrl: `data:${mime};base64,${imageBase64}` }
}

export function parseJsonObject(text: string): Record<string, unknown> {
  const cleaned = text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim()
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start === -1 || end === -1) {
    throw new Error('Vision response was not JSON')
  }
  return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>
}

export function parseWeightFields(parsed: Record<string, unknown>): {
  weight: number | null
  weightUnit: WeightUnit | null
} {
  if (parsed.weight === null || parsed.weight === undefined || parsed.weight === '') {
    return { weight: null, weightUnit: null }
  }
  const weight = Number(parsed.weight)
  if (Number.isNaN(weight)) {
    return { weight: null, weightUnit: null }
  }
  const weightUnit = normalizeWeightUnit(parsed.weightUnit, 'kg')
  return { weight, weightUnit }
}

export function parseExerciseName(value: unknown): string {
  if (typeof value !== 'string') return 'Unknown Exercise'
  const name = value.trim()
  if (!name || name === 'null' || name === 'undefined' || name.toLowerCase() === 'unknown') {
    return 'Unknown Exercise'
  }
  return name
}
