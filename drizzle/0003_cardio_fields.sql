ALTER TABLE "exercises" ADD COLUMN IF NOT EXISTS "kind" text DEFAULT 'strength' NOT NULL;
ALTER TABLE "exercises" ADD COLUMN IF NOT EXISTS "duration_sec" integer;
ALTER TABLE "exercises" ADD COLUMN IF NOT EXISTS "level" numeric(6, 2);
