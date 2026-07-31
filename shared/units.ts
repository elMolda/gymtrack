export type WeightUnit = 'kg' | 'lb'

export const WEIGHT_UNITS: WeightUnit[] = ['kg', 'lb']

const LB_PER_KG = 2.2046226218

export function isWeightUnit(value: unknown): value is WeightUnit {
  return value === 'kg' || value === 'lb'
}

export function normalizeWeightUnit(value: unknown, fallback: WeightUnit = 'kg'): WeightUnit {
  if (typeof value !== 'string') return fallback
  const v = value.trim().toLowerCase()
  if (v === 'kg' || v === 'kgs' || v === 'kilo' || v === 'kilos' || v === 'kilogram' || v === 'kilograms') {
    return 'kg'
  }
  if (v === 'lb' || v === 'lbs' || v === 'pound' || v === 'pounds' || v === '#') {
    return 'lb'
  }
  return fallback
}

export function toKg(value: number, unit: WeightUnit): number {
  return unit === 'kg' ? value : value / LB_PER_KG
}

export function fromKg(kg: number, unit: WeightUnit): number {
  return unit === 'kg' ? kg : kg * LB_PER_KG
}

export function convertWeight(value: number, from: WeightUnit, to: WeightUnit): number {
  if (from === to) return value
  return fromKg(toKg(value, from), to)
}

export function roundWeight(value: number, digits = 1): number {
  const f = 10 ** digits
  return Math.round(value * f) / f
}

export function formatWeight(value: number, unit: WeightUnit, digits = 1): string {
  return `${roundWeight(value, digits)} ${unit}`
}
