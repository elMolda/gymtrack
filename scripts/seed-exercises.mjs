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

const rows = [...new Map(
  names
    .map((name) => String(name).trim())
    .filter(Boolean)
    .map((name) => [normalize(name), { name, name_normalized: normalize(name) }])
).values()]

const sql = postgres(url, { prepare: false })

try {
  // Upsert by normalized name so re-running seed is safe
  for (const row of rows) {
    await sql`
      INSERT INTO exercise_catalog (name, name_normalized)
      VALUES (${row.name}, ${row.name_normalized})
      ON CONFLICT (name_normalized)
      DO UPDATE SET name = EXCLUDED.name
    `
  }

  const [{ count }] = await sql`SELECT count(*)::int AS count FROM exercise_catalog`
  console.log(`Seeded exercise catalog: ${count} exercises`)
} finally {
  await sql.end()
}
