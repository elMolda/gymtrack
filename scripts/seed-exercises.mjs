import { config } from 'dotenv'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import postgres from 'postgres'

config({ path: '.env.local' })
config({ path: '.env' })

const url = process.env.DATABASE_URL
if (!url) {
  console.error('DATABASE_URL is required (.env.local)')
  process.exit(1)
}

const __dirname = dirname(fileURLToPath(import.meta.url))
const names = JSON.parse(readFileSync(join(__dirname, '../server/db/seed/exercises.json'), 'utf8'))

function normalize(name) {
  return String(name).trim().toLowerCase().replace(/\s+/g, ' ')
}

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

/** Keep in sync with shared/muscleGroup.ts resolveMuscleGroupHeuristic */
function resolveMuscleGroup(name) {
  const n = normalize(name)
  if (!n) return 'other'
  if (CARDIO_PATTERNS.some((p) => n === p || n.includes(p))) return 'cardio'

  if (
    /\b(crunch|plank|sit[- ]?up|russian twist|ab wheel|woodchop|hanging leg|mountain climber|bicycle|rollout|leg raise|ab crunch|superman)\b/.test(
      n
    )
  ) {
    return 'core'
  }

  if (/\b(bench|chest|pec|fly|flye|crossover|push[- ]?up|floor press|pullover)\b/.test(n)) {
    return 'chest'
  }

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

  if (/\b(curl|tricep|skull|kickback|pushdown|wrist|preacher|hammer|dip)\b/.test(n) || /\bextension\b/.test(n)) {
    return 'arms'
  }

  return 'other'
}

const rows = [
  ...new Map(
    names
      .map((name) => String(name).trim())
      .filter(Boolean)
      .map((name) => [
        normalize(name),
        {
          name,
          name_normalized: normalize(name),
          muscle_group: resolveMuscleGroup(name)
        }
      ])
  ).values()
]

const sql = postgres(url, { prepare: false })

try {
  for (const row of rows) {
    await sql`
      INSERT INTO exercise_catalog (name, name_normalized, muscle_group)
      VALUES (${row.name}, ${row.name_normalized}, ${row.muscle_group})
      ON CONFLICT (name_normalized)
      DO UPDATE SET
        name = EXCLUDED.name,
        muscle_group = EXCLUDED.muscle_group
    `
  }

  const [{ count }] = await sql`SELECT count(*)::int AS count FROM exercise_catalog`
  console.log(`Seeded exercise catalog: ${count} exercises (with muscle groups)`)
} finally {
  await sql.end()
}
