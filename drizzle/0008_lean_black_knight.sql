CREATE TYPE "public"."play_style" AS ENUM('standard', 'mashup', 'edit', 'remix', 'bootleg', 'acapella', 'instrumental');--> statement-breakpoint
ALTER TABLE "tracklist_entries" ADD COLUMN "play_style" "play_style" DEFAULT 'standard' NOT NULL;--> statement-breakpoint
ALTER TABLE "tracklist_entries" ADD COLUMN "with_previous" boolean DEFAULT false NOT NULL;