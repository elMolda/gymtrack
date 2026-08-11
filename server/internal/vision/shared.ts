import { normalizeWeightUnit, type WeightUnit } from '../../../shared/units'

export const EQUIPMENT_PROMPT = `You are an expert gym equipment vision assistant. Look at this photo of gym equipment.

Step 1 — Identify the exercise
- Return a common English exercise name (e.g. "Leg Extension", "Chest Press", "Treadmill").

Step 2 — Decide hasWeight (equipment type, NOT whether you can read a number)
- hasWeight=true: strength / loadable equipment — weight stack with pin, toggle/lever columns, plate-loaded, cables with stack, smith, dumbbells/barbells, machines like leg extension/press/curl, etc.
- hasWeight=false: cardio / time-based machines only — treadmill, elliptical, bike, rower, stair climber, ski erg, etc.
- CRITICAL: If this is a strength machine but the selected weight is unclear, out of frame, or unreadable, still set hasWeight=true and weight=null. Do NOT set hasWeight=false just because you cannot read the load.

Step 3 — Read weight only when hasWeight=true
1. Identify the mechanism: traditional pin stack, RED/OFF vs GREEN/ON toggle levers, plate-loaded, or digital display.
2. Check micro-weights / incremental dials at the top of the stack (e.g. "+5 lb", "+2.5 lb").
3. total weight = main selected weight + engaged incremental weight.
4. If you cannot determine the number confidently, set weight=null and weightUnit=null (keep hasWeight=true).

Return JSON ONLY:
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
