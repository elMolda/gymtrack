import { config } from 'dotenv'
import { defineConfig } from 'drizzle-kit'

config({ path: '.env.local' })
config({ path: '.env' })

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) {
  throw new Error(
    'DATABASE_URL is required for drizzle-kit.\n' +
      '  Local: set DATABASE_URL in .env.local (see .env.local.example)\n' +
      '  Or: docker compose up --build'
  )
}

export default defineConfig({
  schema: './server/utils/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: databaseUrl
  },
  strict: true,
  verbose: true
})
