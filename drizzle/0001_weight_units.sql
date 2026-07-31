ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "display_weight_unit" text DEFAULT 'kg' NOT NULL;
ALTER TABLE "exercises" ADD COLUMN IF NOT EXISTS "weight_unit" text DEFAULT 'kg' NOT NULL;
-- icon emoji no longer used by the app; column left nullable for existing rows
