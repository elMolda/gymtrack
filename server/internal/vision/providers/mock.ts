import type { WeightUnit } from '../../../../shared/units'
import type { EquipmentDetection, VisionImageInput, VisionProvider, WeightDetection } from '../types'

const CATALOG = [
  { name: 'Leg Press', hasWeight: true },
  { name: 'Chest Press', hasWeight: true },
  { name: 'Lat Pulldown', hasWeight: true },
  { name: 'Cable Crossover', hasWeight: true },
  { name: 'Smith Machine Squat', hasWeight: true },
  { name: 'Leg Extension', hasWeight: true },
  { name: 'Seated Row', hasWeight: true },
  { name: 'Shoulder Press', hasWeight: true },
  { name: 'Treadmill', hasWeight: false },
  { name: 'Elliptical', hasWeight: false }
] as const

const WEIGHTS = [5, 10, 15, 20, 25, 30, 40, 50, 60, 70, 80, 100]
const UNITS: WeightUnit[] = ['kg', 'lb']

function pickWeight() {
  return WEIGHTS[Math.floor(Math.random() * WEIGHTS.length)]!
}

function pickUnit(): WeightUnit {
  return UNITS[Math.floor(Math.random() * UNITS.length)]!
}

/**
 * Deterministic-enough mock for local/dev when GEMINI_API_KEY is absent.
 * Still accepts an image so the client flow is identical.
 */
export function createMockVisionProvider(): VisionProvider {
  return {
    name: 'mock',
    async detectEquipment(_input: VisionImageInput): Promise<EquipmentDetection> {
      await sleep(600)
      const item = CATALOG[Math.floor(Math.random() * CATALOG.length)]!
      const weightVisible = item.hasWeight && Math.random() > 0.4
      return {
        exerciseName: item.name,
        weight: weightVisible ? pickWeight() : null,
        weightUnit: weightVisible ? pickUnit() : null,
        hasWeight: item.hasWeight,
        confidence: 0.72 + Math.random() * 0.2,
        provider: 'mock'
      }
    },
    async detectWeight(_input: VisionImageInput): Promise<WeightDetection> {
      await sleep(500)
      return {
        weight: pickWeight(),
        weightUnit: pickUnit(),
        confidence: 0.7 + Math.random() * 0.25,
        provider: 'mock'
      }
    }
  }
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms))
}
