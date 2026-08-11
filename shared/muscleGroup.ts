import { isCardioExerciseName } from './exerciseKind'

export const MUSCLE_GROUP_IDS = [
  'chest',
  'back',
  'shoulders',
  'arms',
  'legs',
  'core',
  'cardio',
  'other'
] as const

export type MuscleGroupId = (typeof MUSCLE_GROUP_IDS)[number]

export const MUSCLE_GROUP_LABELS: Record<MuscleGroupId, string> = {
  chest: 'Chest',
  back: 'Back',
  shoulders: 'Shoulders',
  arms: 'Arms',
  legs: 'Legs',
  core: 'Core',
  cardio: 'Cardio',
  other: 'Other'
}

export const MUSCLE_GROUP_SHORT: Record<MuscleGroupId, string> = {
  chest: 'CH',
  back: 'BK',
  shoulders: 'SH',
  arms: 'AR',
  legs: 'LG',
  core: 'CO',
  cardio: 'CA',
  other: 'OT'
}

export function normalizeExerciseName(name: string): string {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
}

export function isMuscleGroupId(value: string | null | undefined): value is MuscleGroupId {
  return !!value && (MUSCLE_GROUP_IDS as readonly string[]).includes(value)
}

/**
 * Keyword heuristics for custom names (and seeding catalog).
 * More specific patterns first.
 */
export function resolveMuscleGroupHeuristic(name: string): MuscleGroupId {
  const n = normalizeExerciseName(name)
  if (!n) return 'other'
  if (isCardioExerciseName(name)) return 'cardio'

  if (
    /\b(crunch|plank|sit[- ]?up|russian twist|ab wheel|woodchop|hanging leg|mountain climber|bicycle|rollout|leg raise|ab crunch|superman)\b/.test(
      n
    )
  ) {
    return 'core'
  }

  if (
    /\b(bench|chest|pec|fly|flye|crossover|push[- ]?up|floor press|pullover)\b/.test(n)
  ) {
    return 'chest'
  }

  // Legs before arms so "leg curl" / "leg extension" don't become arms
  if (
    /\b(squat|lunge|calf|glute|hack squat|nordic|pistol|step[- ]?up|wall sit|sled|romanian|stiff[- ]?leg|sumo deadlift|trap bar|zercher|bulgarian|abduction|adduction|leg press|leg curl|leg extension|hip thrust|hip abduction|hip adduction|glute bridge|glute kickback|good morning|kettlebell swing|box jump|box squat|walking lunge|reverse lunge|split squat|donkey calf|glute-ham|jefferson)\b/.test(
      n
    ) ||
    /\bhip\b/.test(n)
  ) {
    return 'legs'
  }

  if (
    /\b(row|pulldown|pull[- ]?up|chin[- ]?up|lat |face pull|shrug|hyperextension|pendlay|t[- ]?bar|deadlift|pull[- ]?apart|pull[- ]?through|inverted row)\b/.test(
      n
    )
  ) {
    return 'back'
  }

  if (
    /\b(shoulder|lateral raise|front raise|rear delt|upright row|arnold|military|overhead press|standing overhead|push press|delt|landmine press)\b/.test(
      n
    ) ||
    (/\bpress\b/.test(n) && !/\b(chest|bench|leg|floor)\b/.test(n))
  ) {
    return 'shoulders'
  }

  if (
    /\b(curl|tricep|skull|kickback|pushdown|wrist|preacher|hammer|dip)\b/.test(n) ||
    /\bextension\b/.test(n)
  ) {
    return 'arms'
  }

  if (/\bbattle ropes|medicine ball|farmer|hang clean\b/.test(n)) {
    return 'other'
  }

  return 'other'
}

export function resolveMuscleGroup(
  name: string,
  catalog?: Map<string, MuscleGroupId> | ReadonlyMap<string, MuscleGroupId>
): MuscleGroupId {
  const key = normalizeExerciseName(name)
  const fromCatalog = catalog?.get(key)
  if (fromCatalog) return fromCatalog
  return resolveMuscleGroupHeuristic(name)
}
