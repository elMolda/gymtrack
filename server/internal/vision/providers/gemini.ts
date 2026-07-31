import { normalizeWeightUnit, type WeightUnit } from '../../../../shared/units'
import type { EquipmentDetection, VisionImageInput, VisionProvider, WeightDetection } from '../types'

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

/** Alias that tracks Google's current Flash model (2.5 is blocked for many new keys). */
const DEFAULT_MODEL = 'gemini-flash-latest'

function stripDataUrl(imageBase64: string): { data: string; mime: string } {
  const match = /^data:([^;]+);base64,(.+)$/.exec(imageBase64)
  if (match) {
    return { mime: match[1]!, data: match[2]! }
  }
  return { mime: 'image/jpeg', data: imageBase64 }
}

function parseJsonObject(text: string): Record<string, unknown> {
  const cleaned = text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim()
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start === -1 || end === -1) {
    throw new Error('Gemini response was not JSON')
  }
  return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>
}

function parseWeightFields(parsed: Record<string, unknown>): {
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

function parseExerciseName(value: unknown): string {
  if (typeof value !== 'string') return 'Unknown Exercise'
  const name = value.trim()
  if (!name || name === 'null' || name === 'undefined' || name.toLowerCase() === 'unknown') {
    return 'Unknown Exercise'
  }
  return name
}

async function geminiGenerate(
  apiKey: string,
  model: string,
  prompt: string,
  input: VisionImageInput
) {
  const { data, mime } = stripDataUrl(input.imageBase64)
  const mimeType = input.mimeType || mime

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: prompt },
            { inline_data: { mime_type: mimeType, data } }
          ]
        }
      ],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json'
      }
    })
  })

  if (!res.ok) {
    const body = await res.text()
    throw new Error(`Gemini error ${res.status}: ${body.slice(0, 300)}`)
  }

  const json = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
  }
  const text = json.candidates?.[0]?.content?.parts?.[0]?.text
  if (!text) throw new Error('Empty Gemini response')
  return parseJsonObject(text)
}

/**
 * Gemini Flash vision provider.
 * Kept isolated — app code never imports this module directly.
 */
export function createGeminiVisionProvider(
  apiKey: string,
  model = DEFAULT_MODEL
): VisionProvider {
  return {
    name: `gemini:${model}`,
    async detectEquipment(input: VisionImageInput): Promise<EquipmentDetection> {
      const parsed = await geminiGenerate(apiKey, model, EQUIPMENT_PROMPT, input)
      const { weight, weightUnit } = parseWeightFields(parsed)
      const hasWeight = Boolean(parsed.hasWeight ?? weight !== null)

      return {
        exerciseName: parseExerciseName(parsed.exerciseName),
        weight: hasWeight ? weight : null,
        weightUnit: hasWeight ? weightUnit : null,
        hasWeight,
        confidence: Number(parsed.confidence ?? 0.5),
        provider: `gemini:${model}`
      }
    },
    async detectWeight(input: VisionImageInput): Promise<WeightDetection> {
      const parsed = await geminiGenerate(apiKey, model, WEIGHT_PROMPT, input)
      const { weight, weightUnit } = parseWeightFields(parsed)

      return {
        weight: weight ?? 0,
        weightUnit: weightUnit ?? 'kg',
        confidence: Number(parsed.confidence ?? 0.5),
        provider: `gemini:${model}`
      }
    }
  }
}
