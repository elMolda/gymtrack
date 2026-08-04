import { normalizeWeightUnit, type WeightUnit } from '../../../shared/units'

export const EQUIPMENT_PROMPT = `You are an expert gym equipment OCR assistant. Look at this photo of gym equipment.

To calculate the exact weight:
1. Identify the machine mechanism:
   - Is it a traditional stack with a single inserted pin?
   - Is it a lever/toggle system with RED (OFF) / GREEN (ON) columns? (If so, look for which yellow lever is flipped towards the GREEN / ON column).
   - Is it plate-loaded or a digital display?
2. Check for micro-weights or incremental dials near the top of the stack (e.g., "+5 lb" or "+2.5 lb" knobs/dials).
3. Calculate the total selected weight by adding the main selected weight + any active incremental dial weight.

Return JSON ONLY with this schema:
{
  "exerciseName": "string",
  "weight": number or null,
  "weightUnit": "lb" or "kg" or null,
  "hasWeight": boolean,
  "confidence": number
}`

export const WEIGHT_PROMPT = `You are a specialized gym weight OCR engine.

Analyze the image following these exact rules:
- Look for a pin inserted into a plate stack.
- IF NO PIN: Look for toggle/flip switches on a dual column (e.g., green "ON" vs red "OFF"). Find the value aligned with the lever pushed to "ON".
- ALWAYS inspect the top of the weight stack for rotary add-on dials or drop-down micro-weights (like "+5 lb", "+2.5 lb").
- Calculate total_weight = main_selected_weight + engaged_incremental_weight.

Return JSON ONLY:
{
  "weight": number,
  "weightUnit": "lb" or "kg",
  "mechanismType": "traditional_pin" | "toggle_lever" | "plate_loaded" | "digital",
  "confidence": number
}`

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
