CREATE TABLE IF NOT EXISTS "exercise_catalog" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"name_normalized" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "exercise_catalog_name_normalized_idx" ON "exercise_catalog" USING btree ("name_normalized");
