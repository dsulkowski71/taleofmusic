CREATE TYPE "public"."media_link_status" AS ENUM('pending', 'accepted', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."media_platform" AS ENUM('beatport', 'spotify', 'apple_music', 'youtube', 'soundcloud', 'bandcamp', 'traxsource');--> statement-breakpoint
CREATE TABLE "track_media_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"track_id" uuid NOT NULL,
	"platform" "media_platform" NOT NULL,
	"url" varchar(500) NOT NULL,
	"status" "media_link_status" DEFAULT 'pending' NOT NULL,
	"dj_set_id" uuid,
	"user_id" uuid,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "track_media_links_track_url_unique" UNIQUE("track_id","url")
);
--> statement-breakpoint
ALTER TABLE "track_media_links" ADD CONSTRAINT "track_media_links_track_id_tracks_id_fk" FOREIGN KEY ("track_id") REFERENCES "public"."tracks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "track_media_links" ADD CONSTRAINT "track_media_links_dj_set_id_dj_sets_id_fk" FOREIGN KEY ("dj_set_id") REFERENCES "public"."dj_sets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "track_media_links" ADD CONSTRAINT "track_media_links_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "track_media_links_status_idx" ON "track_media_links" USING btree ("status","created_at");