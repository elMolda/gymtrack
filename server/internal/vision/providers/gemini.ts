import {
  EQUIPMENT_PROMPT,
  WEIGHT_PROMPT,
  parseExerciseName,
  parseJsonObject,
  parseWeightFields,
  stripDataUrl
} from '../shared'
import type { EquipmentDetection, VisionImageInput, VisionProvider, WeightDetection } from '../types'

/** Alias that tracks Google's current Flash model (2.5 is blocked for many new keys). */
const DEFAULT_MODEL = 'gemini-flash-latest'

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
