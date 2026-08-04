export type ExerciseKind = 'strength' | 'cardio'

/** Machine / cardio names that log time + level instead of sets/reps. */
const CARDIO_PATTERNS = [
  'treadmill',
  'elliptical',
  'stair climber',
  'stairclimber',
  'stairmaster',
  'stair mill',
  'stairmill',
  'escalator',
  'rowing machine',
  'rower',
  'air bike',
  'assault bike',
  'stationary bike',
  'spin bike',
  'exercise bike',
  'bike erg',
  'ski erg',
  'jump rope'
]

export function isCardioExerciseName(name: string): boolean {
  const n = name.trim().toLowerCase().replace(/\s+/g, ' ')
  if (!n) return false
  return CARDIO_PATTERNS.some((p) => n === p || n.includes(p))
}

/**
 * Prefer name match; fall back to vision `hasWeight: false` (cardio machines).
 */
export function resolveExerciseKind(
  name: string,
  hasWeight?: boolean | null
): ExerciseKind {
  if (isCardioExerciseName(name)) return 'cardio'
  if (hasWeight === false) return 'cardio'
  return 'strength'
}

export function formatExerciseDuration(totalSec: number): string {
  const sec = Math.max(0, Math.round(totalSec))
  const m = Math.floor(sec / 60)
  const s = sec % 60
  if (m >= 60) {
    const h = Math.floor(m / 60)
    const mins = m % 60
    return `${h}h ${mins}m`
  }
  if (s === 0) return `${m}m`
  return `${m}:${String(s).padStart(2, '0')}`
}
