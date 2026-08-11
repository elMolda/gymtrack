import {
  EQUIPMENT_PROMPT,
  WEIGHT_PROMPT,
  parseExerciseName,
  parseJsonObject,
  parseWeightFields,
  stripDataUrl
} from '../shared'
import type { EquipmentDetection, VisionImageInput, VisionProvider, WeightDetection } from '../types'

export const DEFAULT_WORKERS_AI_MODEL = '@cf/meta/llama-3.2-11b-vision-instruct'

export type WorkersAiRun = (model: string, input: Record<string, unknown>) => Promise<unknown>

function extractText(result: unknown): string {
  if (!result) throw new Error('Empty Workers AI response')
  if (typeof result === 'string') return result

  const obj = result as {
    response?: unknown
    result?: { response?: unknown }
    choices?: Array<{ message?: { content?: unknown } }>
  }

  const direct = obj.response
  if (typeof direct === 'string' && direct.trim()) return direct

  const nested = obj.result?.response
  if (typeof nested === 'string' && nested.trim()) return nested

  const choice = obj.choices?.[0]?.message?.content
  if (typeof choice === 'string' && choice.trim()) return choice

  throw new Error('Workers AI response missing text')
}

/**
 * Llama 3.2 Vision on Workers AI expects `messages` + a top-level `image`
 * (data URL or raw base64) — not OpenAI-style multimodal content parts.
 * @see https://developers.cloudflare.com/workers-ai/guides/tutorials/llama-vision-tutorial/
 */
async function workersAiGenerate(
  run: WorkersAiRun,
  model: string,
  prompt: string,
  input: VisionImageInput
) {
  const { data, dataUrl, mime } = stripDataUrl(input.imageBase64)
  const mimeType = input.mimeType || mime
  const image =
    dataUrl.startsWith('data:') ? dataUrl : `data:${mimeType};base64,${data || input.imageBase64}`

  const result = await run(model, {
    messages: [
      {
        role: 'system',
        content:
          'You are a gym equipment OCR assistant. Follow the user instructions carefully. Reply with valid JSON only — no markdown, no commentary.'
      },
      {
        role: 'user',
        content: prompt
      }
    ],
    image,
    temperature: 0.2,
    max_tokens: 512
  })

  return parseJsonObject(extractText(result))
}

/**
 * Cloudflare Workers AI vision provider (Llama 3.2 Vision by default).
 * Isolated — app code never imports this module directly.
 */
export function createWorkersAiVisionProvider(
  run: WorkersAiRun,
  model = DEFAULT_WORKERS_AI_MODEL
): VisionProvider {
  return {
    name: `workers-ai:${model}`,
    async detectEquipment(input: VisionImageInput): Promise<EquipmentDetection> {
      const parsed = await workersAiGenerate(run, model, EQUIPMENT_PROMPT, input)
      const { weight, weightUnit } = parseWeightFields(parsed)
      const hasWeight = Boolean(parsed.hasWeight ?? weight !== null)

      return {
        exerciseName: parseExerciseName(parsed.exerciseName),
        weight: hasWeight ? weight : null,
        weightUnit: hasWeight ? weightUnit : null,
        hasWeight,
        confidence: Number(parsed.confidence ?? 0.5),
        provider: `workers-ai:${model}`
      }
    },
    async detectWeight(input: VisionImageInput): Promise<WeightDetection> {
      const parsed = await workersAiGenerate(run, model, WEIGHT_PROMPT, input)
      const { weight, weightUnit } = parseWeightFields(parsed)

      return {
        weight: weight ?? 0,
        weightUnit: weightUnit ?? 'kg',
        confidence: Number(parsed.confidence ?? 0.5),
        provider: `workers-ai:${model}`
      }
    }
  }
}
