import { integer, numeric, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core'

export {
  user,
  session,
  account,
  verification,
  userRelations,
  sessionRelations,
  accountRelations
} from '../../internal/db/auth-schema'

/**
 * Owned domain identity. Not FK'd to Better Auth's `user` table —
 * `auth_subject` maps the provider id so we can swap auth later.
 */
export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    email: text('email').notNull().unique(),
    username: text('username'),
    authProvider: text('auth_provider').notNull(),
    authSubject: text('auth_subject').notNull(),
    /** Preferred unit for insights / summaries display */
    displayWeightUnit: text('display_weight_unit').notNull().default('kg'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
  },
  (t) => [uniqueIndex('users_auth_provider_subject_idx').on(t.authProvider, t.authSubject)]
)

export const workouts = pgTable('workouts', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
  durationMs: integer('duration_ms'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
})

export const exercises = pgTable('exercises', {
  id: uuid('id').defaultRandom().primaryKey(),
  workoutId: uuid('workout_id')
    .notNull()
    .references(() => workouts.id, { onDelete: 'cascade' }),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  /** strength | cardio — cardio uses duration/level instead of sets */
  kind: text('kind').notNull().default('strength'),
  /** Weight value as logged (in `weight_unit`) */
  weightKg: numeric('weight_kg', { precision: 10, scale: 2 }).notNull().default('0'),
  weightUnit: text('weight_unit').notNull().default('kg'),
  /** Cardio session length in seconds */
  durationSec: integer('duration_sec'),
  /** Cardio machine level / incline / resistance */
  level: numeric('level', { precision: 6, scale: 2 }),
  photoUrl: text('photo_url'),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
})

/**
 * Seeded catalog of known exercise names for picker / autocomplete.
 * Not user-owned — shared across the app.
 */
export const exerciseCatalog = pgTable(
  'exercise_catalog',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: text('name').notNull(),
    nameNormalized: text('name_normalized').notNull(),
    /** chest | back | shoulders | arms | legs | core | cardio | other */
    muscleGroup: text('muscle_group').notNull().default('other'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
  },
  (t) => [uniqueIndex('exercise_catalog_name_normalized_idx').on(t.nameNormalized)]
)

export const exerciseSets = pgTable('exercise_sets', {
  id: uuid('id').defaultRandom().primaryKey(),
  exerciseId: uuid('exercise_id')
    .notNull()
    .references(() => exercises.id, { onDelete: 'cascade' }),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  reps: integer('reps').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
})

export type User = typeof users.$inferSelect
export type NewUser = typeof users.$inferInsert
export type Workout = typeof workouts.$inferSelect
export type Exercise = typeof exercises.$inferSelect
export type ExerciseSet = typeof exerciseSets.$inferSelect
