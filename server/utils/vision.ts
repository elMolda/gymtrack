import type { H3Event } from 'h3'
import { getCloudflareBinding, getPrivateEnv } from './env'
import { createGeminiVisionProvider } from '../internal/vision/providers/gemini'
import { createMockVisionProvider } from '../internal/vision/providers/mock'
import {
  createWorkersAiVisionProvider,
  DEFAULT_WORKERS_AI_MODEL,
  type WorkersAiRun
} from '../internal/vision/providers/workers-ai'
import type { VisionProvider } from '../internal/vision/types'

export type {
  EquipmentDetection,
  WeightDetection,
  VisionImageInput,
  VisionProvider
} from '../internal/vision/types'

type AiBinding = {
  run: (model: string, input: Record<string, unknown>) => Promise<unknown>
}

function createRestWorkersAiRun(accountId: string, apiToken: string): WorkersAiRun {
  return async (model, input) => {
    const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${model}`
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(input)
    })

    if (!res.ok) {
      const body = await res.text()
      throw new Error(`Workers AI error ${res.status}: ${body.slice(0, 300)}`)
    }

    const json = (await res.json()) as { success?: boolean; result?: unknown; errors?: unknown }
    if (json.success === false) {
      throw new Error(`Workers AI error: ${JSON.stringify(json.errors).slice(0, 300)}`)
    }
    return json.result ?? json
  }
}

function resolveWorkersAiRun(event?: H3Event): WorkersAiRun | null {
  const ai = getCloudflareBinding<AiBinding>(event, 'AI')
  if (ai && typeof ai.run === 'function') {
    return (model, input) => ai.run(model, input)
  }

  const accountId = getPrivateEnv(event, 'CLOUDFLARE_ACCOUNT_ID')
  const apiToken = getPrivateEnv(event, 'CLOUDFLARE_API_TOKEN')
  if (accountId && apiToken) {
    return createRestWorkersAiRun(accountId, apiToken)
  }

  return null
}

function workersAiAvailable(event?: H3Event): boolean {
  return Boolean(resolveWorkersAiRun(event))
}

/**
 * Resolve the vision provider behind a stable facade.
 * VISION_PROVIDER=auto|gemini|workers-ai|mock (default auto).
 */
export function getVisionProvider(event?: H3Event): VisionProvider {
  const mode = (getPrivateEnv(event, 'VISION_PROVIDER') || 'auto').toLowerCase()
  const geminiKey = getPrivateEnv(event, 'GEMINI_API_KEY')
  const geminiModel = getPrivateEnv(event, 'GEMINI_MODEL') || 'gemini-flash-latest'
  const workersModel = getPrivateEnv(event, 'WORKERS_AI_MODEL') || DEFAULT_WORKERS_AI_MODEL

  if (mode === 'mock') return createMockVisionProvider()

  if (mode === 'gemini') {
    if (!geminiKey) throw new Error('GEMINI_API_KEY is required when VISION_PROVIDER=gemini')
    return createGeminiVisionProvider(geminiKey, geminiModel)
  }

  if (mode === 'workers-ai' || mode === 'workers_ai' || mode === 'cloudflare') {
    const run = resolveWorkersAiRun(event)
    if (!run) {
      throw new Error(
        'Workers AI is not configured. Add an AI binding, or set CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_API_TOKEN.'
      )
    }
    return createWorkersAiVisionProvider(run, workersModel)
  }

  // auto: Gemini key → Gemini; else Workers AI if available; else mock
  if (geminiKey) return createGeminiVisionProvider(geminiKey, geminiModel)
  if (workersAiAvailable(event)) {
    return createWorkersAiVisionProvider(resolveWorkersAiRun(event)!, workersModel)
  }
  return createMockVisionProvider()
}
