CREATE TYPE "public"."alias_type" AS ENUM('alternate_name', 'former_name', 'abbreviation', 'misspelling', 'source_title');--> statement-breakpoint
CREATE TYPE "public"."entity_kind" AS ENUM('artist', 'track', 'festival', 'festival_edition', 'event', 'venue', 'dj_set');--> statement-breakpoint
CREATE TYPE "public"."identification_status" AS ENUM('identified', 'proposed', 'unidentified');--> statement-breakpoint
CREATE TYPE "public"."match_status" AS ENUM('pending', 'accepted', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."set_artist_role" AS ENUM('performer', 'b2b', 'guest');--> statement-breakpoint
CREATE TYPE "public"."source_platform" AS ENUM('youtube', 'soundcloud', 'mixcloud');--> statement-breakpoint
CREATE TYPE "public"."track_artist_role" AS ENUM('main', 'featured', 'remixer');--> statement-breakpoint
CREATE TYPE "public"."tracklist_status" AS ENUM('none', 'partial', 'complete');--> statement-breakpoint
CREATE TYPE "public"."visibility" AS ENUM('draft', 'published', 'unlisted', 'removed');--> statement-breakpoint
CREATE TABLE "aliases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entity_id" uuid NOT NULL,
	"name" varchar(300) NOT NULL,
	"name_normalized" varchar(300) NOT NULL,
	"type" "alias_type" DEFAULT 'alternate_name' NOT NULL,
	"source" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "aliases_entity_name_unique" UNIQUE("entity_id","name_normalized"),
	CONSTRAINT "aliases_name_not_blank" CHECK (length(trim("aliases"."name")) > 0)
);
--> statement-breakpoint
CREATE TABLE "entities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "entity_kind" NOT NULL,
	"merged_into_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "entities_id_kind_unique" UNIQUE("id","kind"),
	CONSTRAINT "entities_not_merged_into_self" CHECK ("entities"."merged_into_id" IS NULL OR "entities"."merged_into_id" <> "entities"."id")
);
--> statement-breakpoint
CREATE TABLE "entity_merges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "entity_kind" NOT NULL,
	"source_id" uuid NOT NULL,
	"target_id" uuid NOT NULL,
	"match_candidate_id" uuid,
	"reason" text NOT NULL,
	"merged_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "entity_merges_distinct" CHECK ("entity_merges"."source_id" <> "entity_merges"."target_id"),
	CONSTRAINT "entity_merges_reason_not_blank" CHECK (length(trim("entity_merges"."reason")) > 0)
);
--> statement-breakpoint
CREATE TABLE "match_candidates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "entity_kind" NOT NULL,
	"subject_id" uuid NOT NULL,
	"candidate_id" uuid NOT NULL,
	"score" numeric(4, 3) NOT NULL,
	"evidence" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" "match_status" DEFAULT 'pending' NOT NULL,
	"review_note" text,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "match_candidates_pair_unique" UNIQUE("subject_id","candidate_id"),
	CONSTRAINT "match_candidates_distinct" CHECK ("match_candidates"."subject_id" <> "match_candidates"."candidate_id"),
	CONSTRAINT "match_candidates_score_range" CHECK ("match_candidates"."score" >= 0 AND "match_candidates"."score" <= 1),
	CONSTRAINT "match_candidates_reviewed_when_decided" CHECK (("match_candidates"."status" = 'pending') = ("match_candidates"."reviewed_at" IS NULL))
);
--> statement-breakpoint
CREATE TABLE "slug_redirects" (
	"kind" "entity_kind" NOT NULL,
	"old_slug" varchar(160) NOT NULL,
	"entity_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "slug_redirects_pk" PRIMARY KEY("kind","old_slug")
);
--> statement-breakpoint
CREATE TABLE "artists" (
	"id" uuid PRIMARY KEY NOT NULL,
	"entity_kind" "entity_kind" DEFAULT 'artist' NOT NULL,
	"name" varchar(200) NOT NULL,
	"name_normalized" varchar(200) NOT NULL,
	"slug" varchar(160) NOT NULL,
	"country_code" char(2),
	"visibility" "visibility" DEFAULT 'draft' NOT NULL,
	"indexable" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "artists_slug_unique" UNIQUE("slug"),
	CONSTRAINT "artists_entity_kind_fixed" CHECK ("artists"."entity_kind" = 'artist'),
	CONSTRAINT "artists_slug_format" CHECK ("artists"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
	CONSTRAINT "artists_country_code_format" CHECK ("artists"."country_code" IS NULL OR "artists"."country_code" ~ '^[A-Z]{2}$'),
	CONSTRAINT "artists_indexable_requires_published" CHECK ("artists"."indexable" = false OR "artists"."visibility" = 'published')
);
--> statement-breakpoint
CREATE TABLE "events" (
	"id" uuid PRIMARY KEY NOT NULL,
	"entity_kind" "entity_kind" DEFAULT 'event' NOT NULL,
	"name" varchar(200) NOT NULL,
	"name_normalized" varchar(200) NOT NULL,
	"slug" varchar(160) NOT NULL,
	"starts_on" date,
	"venue_id" uuid,
	"visibility" "visibility" DEFAULT 'draft' NOT NULL,
	"indexable" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "events_slug_unique" UNIQUE("slug"),
	CONSTRAINT "events_entity_kind_fixed" CHECK ("events"."entity_kind" = 'event'),
	CONSTRAINT "events_slug_format" CHECK ("events"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
	CONSTRAINT "events_indexable_requires_published" CHECK ("events"."indexable" = false OR "events"."visibility" = 'published')
);
--> statement-breakpoint
CREATE TABLE "festival_editions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"entity_kind" "entity_kind" DEFAULT 'festival_edition' NOT NULL,
	"festival_id" uuid NOT NULL,
	"year" smallint NOT NULL,
	"label" varchar(120),
	"slug" varchar(160) NOT NULL,
	"starts_on" date,
	"ends_on" date,
	"venue_id" uuid,
	"visibility" "visibility" DEFAULT 'draft' NOT NULL,
	"indexable" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "festival_editions_festival_slug_unique" UNIQUE("festival_id","slug"),
	CONSTRAINT "festival_editions_entity_kind_fixed" CHECK ("festival_editions"."entity_kind" = 'festival_edition'),
	CONSTRAINT "festival_editions_slug_format" CHECK ("festival_editions"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
	CONSTRAINT "festival_editions_year_range" CHECK ("festival_editions"."year" BETWEEN 1950 AND 2100),
	CONSTRAINT "festival_editions_dates_order" CHECK ("festival_editions"."starts_on" IS NULL OR "festival_editions"."ends_on" IS NULL OR "festival_editions"."ends_on" >= "festival_editions"."starts_on"),
	CONSTRAINT "festival_editions_indexable_requires_published" CHECK ("festival_editions"."indexable" = false OR "festival_editions"."visibility" = 'published')
);
--> statement-breakpoint
CREATE TABLE "festivals" (
	"id" uuid PRIMARY KEY NOT NULL,
	"entity_kind" "entity_kind" DEFAULT 'festival' NOT NULL,
	"name" varchar(200) NOT NULL,
	"name_normalized" varchar(200) NOT NULL,
	"slug" varchar(160) NOT NULL,
	"visibility" "visibility" DEFAULT 'draft' NOT NULL,
	"indexable" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "festivals_slug_unique" UNIQUE("slug"),
	CONSTRAINT "festivals_entity_kind_fixed" CHECK ("festivals"."entity_kind" = 'festival'),
	CONSTRAINT "festivals_slug_format" CHECK ("festivals"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
	CONSTRAINT "festivals_indexable_requires_published" CHECK ("festivals"."indexable" = false OR "festivals"."visibility" = 'published')
);
--> statement-breakpoint
CREATE TABLE "stages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"festival_edition_id" uuid,
	"event_id" uuid,
	"name" varchar(160) NOT NULL,
	"name_normalized" varchar(160) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stages_edition_name_unique" UNIQUE("festival_edition_id","name_normalized"),
	CONSTRAINT "stages_event_name_unique" UNIQUE("event_id","name_normalized"),
	CONSTRAINT "stages_exactly_one_parent" CHECK (("stages"."festival_edition_id" IS NULL) <> ("stages"."event_id" IS NULL))
);
--> statement-breakpoint
CREATE TABLE "track_artists" (
	"track_id" uuid NOT NULL,
	"artist_id" uuid NOT NULL,
	"role" "track_artist_role" DEFAULT 'main' NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "track_artists_pk" PRIMARY KEY("track_id","artist_id","role"),
	CONSTRAINT "track_artists_position_positive" CHECK ("track_artists"."position" >= 0)
);
--> statement-breakpoint
CREATE TABLE "tracks" (
	"id" uuid PRIMARY KEY NOT NULL,
	"entity_kind" "entity_kind" DEFAULT 'track' NOT NULL,
	"title" varchar(300) NOT NULL,
	"title_normalized" varchar(300) NOT NULL,
	"version" varchar(200),
	"slug" varchar(160) NOT NULL,
	"label_name" varchar(200),
	"release_year" smallint,
	"visibility" "visibility" DEFAULT 'draft' NOT NULL,
	"indexable" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tracks_slug_unique" UNIQUE("slug"),
	CONSTRAINT "tracks_entity_kind_fixed" CHECK ("tracks"."entity_kind" = 'track'),
	CONSTRAINT "tracks_slug_format" CHECK ("tracks"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
	CONSTRAINT "tracks_release_year_range" CHECK ("tracks"."release_year" IS NULL OR "tracks"."release_year" BETWEEN 1900 AND 2100),
	CONSTRAINT "tracks_indexable_requires_published" CHECK ("tracks"."indexable" = false OR "tracks"."visibility" = 'published')
);
--> statement-breakpoint
CREATE TABLE "venues" (
	"id" uuid PRIMARY KEY NOT NULL,
	"entity_kind" "entity_kind" DEFAULT 'venue' NOT NULL,
	"name" varchar(200) NOT NULL,
	"name_normalized" varchar(200) NOT NULL,
	"slug" varchar(160) NOT NULL,
	"city" varchar(120),
	"country_code" char(2),
	"visibility" "visibility" DEFAULT 'draft' NOT NULL,
	"indexable" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "venues_slug_unique" UNIQUE("slug"),
	CONSTRAINT "venues_entity_kind_fixed" CHECK ("venues"."entity_kind" = 'venue'),
	CONSTRAINT "venues_slug_format" CHECK ("venues"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
	CONSTRAINT "venues_country_code_format" CHECK ("venues"."country_code" IS NULL OR "venues"."country_code" ~ '^[A-Z]{2}$'),
	CONSTRAINT "venues_indexable_requires_published" CHECK ("venues"."indexable" = false OR "venues"."visibility" = 'published')
);
--> statement-breakpoint
CREATE TABLE "dj_set_artists" (
	"dj_set_id" uuid NOT NULL,
	"artist_id" uuid NOT NULL,
	"role" "set_artist_role" DEFAULT 'performer' NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "dj_set_artists_pk" PRIMARY KEY("dj_set_id","artist_id"),
	CONSTRAINT "dj_set_artists_position_positive" CHECK ("dj_set_artists"."position" >= 0)
);
--> statement-breakpoint
CREATE TABLE "dj_sets" (
	"id" uuid PRIMARY KEY NOT NULL,
	"entity_kind" "entity_kind" DEFAULT 'dj_set' NOT NULL,
	"slug" varchar(160) NOT NULL,
	"display_title" varchar(300) NOT NULL,
	"display_title_normalized" varchar(300) NOT NULL,
	"performed_on" date,
	"festival_edition_id" uuid,
	"event_id" uuid,
	"stage_id" uuid,
	"venue_id" uuid,
	"duration_seconds" integer,
	"tracklist_status" "tracklist_status" DEFAULT 'none' NOT NULL,
	"visibility" "visibility" DEFAULT 'draft' NOT NULL,
	"indexable" boolean DEFAULT false NOT NULL,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dj_sets_slug_unique" UNIQUE("slug"),
	CONSTRAINT "dj_sets_entity_kind_fixed" CHECK ("dj_sets"."entity_kind" = 'dj_set'),
	CONSTRAINT "dj_sets_slug_format" CHECK ("dj_sets"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
	CONSTRAINT "dj_sets_indexable_requires_published" CHECK ("dj_sets"."indexable" = false OR "dj_sets"."visibility" = 'published'),
	CONSTRAINT "dj_sets_duration_positive" CHECK ("dj_sets"."duration_seconds" IS NULL OR "dj_sets"."duration_seconds" > 0),
	CONSTRAINT "dj_sets_published_at_when_published" CHECK ("dj_sets"."visibility" <> 'published' OR "dj_sets"."published_at" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "set_sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"dj_set_id" uuid NOT NULL,
	"platform" "source_platform" NOT NULL,
	"external_id" varchar(300) NOT NULL,
	"url" text NOT NULL,
	"original_title" text,
	"original_description" text,
	"thumbnail_url" text,
	"duration_seconds" integer,
	"uploaded_at" timestamp with time zone,
	"fetched_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "set_sources_platform_external_unique" UNIQUE("platform","external_id"),
	CONSTRAINT "set_sources_url_https" CHECK ("set_sources"."url" ~ '^https://'),
	CONSTRAINT "set_sources_thumbnail_https" CHECK ("set_sources"."thumbnail_url" IS NULL OR "set_sources"."thumbnail_url" ~ '^https://')
);
--> statement-breakpoint
CREATE TABLE "tracklist_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"dj_set_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"start_seconds" integer,
	"track_id" uuid,
	"raw_artist" varchar(300),
	"raw_title" varchar(300),
	"raw_version" varchar(200),
	"identification" "identification_status" DEFAULT 'unidentified' NOT NULL,
	"officially_confirmed" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tracklist_entries_set_position_unique" UNIQUE("dj_set_id","position"),
	CONSTRAINT "tracklist_entries_position_positive" CHECK ("tracklist_entries"."position" >= 1),
	CONSTRAINT "tracklist_entries_start_non_negative" CHECK ("tracklist_entries"."start_seconds" IS NULL OR "tracklist_entries"."start_seconds" >= 0),
	CONSTRAINT "tracklist_entries_identified_has_track" CHECK ("tracklist_entries"."identification" <> 'identified' OR "tracklist_entries"."track_id" IS NOT NULL),
	CONSTRAINT "tracklist_entries_confirmed_requires_identified" CHECK ("tracklist_entries"."officially_confirmed" = false OR "tracklist_entries"."identification" = 'identified')
);
--> statement-breakpoint
ALTER TABLE "aliases" ADD CONSTRAINT "aliases_entity_id_entities_id_fk" FOREIGN KEY ("entity_id") REFERENCES "public"."entities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entities" ADD CONSTRAINT "entities_merged_into_id_entities_id_fk" FOREIGN KEY ("merged_into_id") REFERENCES "public"."entities"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entity_merges" ADD CONSTRAINT "entity_merges_match_candidate_id_match_candidates_id_fk" FOREIGN KEY ("match_candidate_id") REFERENCES "public"."match_candidates"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entity_merges" ADD CONSTRAINT "entity_merges_source_fk" FOREIGN KEY ("source_id","kind") REFERENCES "public"."entities"("id","kind") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entity_merges" ADD CONSTRAINT "entity_merges_target_fk" FOREIGN KEY ("target_id","kind") REFERENCES "public"."entities"("id","kind") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_candidates" ADD CONSTRAINT "match_candidates_subject_fk" FOREIGN KEY ("subject_id","kind") REFERENCES "public"."entities"("id","kind") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_candidates" ADD CONSTRAINT "match_candidates_candidate_fk" FOREIGN KEY ("candidate_id","kind") REFERENCES "public"."entities"("id","kind") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "slug_redirects" ADD CONSTRAINT "slug_redirects_entity_fk" FOREIGN KEY ("entity_id","kind") REFERENCES "public"."entities"("id","kind") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "artists" ADD CONSTRAINT "artists_entity_fk" FOREIGN KEY ("id","entity_kind") REFERENCES "public"."entities"("id","kind") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_venue_id_venues_id_fk" FOREIGN KEY ("venue_id") REFERENCES "public"."venues"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_entity_fk" FOREIGN KEY ("id","entity_kind") REFERENCES "public"."entities"("id","kind") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "festival_editions" ADD CONSTRAINT "festival_editions_festival_id_festivals_id_fk" FOREIGN KEY ("festival_id") REFERENCES "public"."festivals"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "festival_editions" ADD CONSTRAINT "festival_editions_venue_id_venues_id_fk" FOREIGN KEY ("venue_id") REFERENCES "public"."venues"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "festival_editions" ADD CONSTRAINT "festival_editions_entity_fk" FOREIGN KEY ("id","entity_kind") REFERENCES "public"."entities"("id","kind") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "festivals" ADD CONSTRAINT "festivals_entity_fk" FOREIGN KEY ("id","entity_kind") REFERENCES "public"."entities"("id","kind") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stages" ADD CONSTRAINT "stages_festival_edition_id_festival_editions_id_fk" FOREIGN KEY ("festival_edition_id") REFERENCES "public"."festival_editions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stages" ADD CONSTRAINT "stages_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "track_artists" ADD CONSTRAINT "track_artists_track_id_tracks_id_fk" FOREIGN KEY ("track_id") REFERENCES "public"."tracks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "track_artists" ADD CONSTRAINT "track_artists_artist_id_artists_id_fk" FOREIGN KEY ("artist_id") REFERENCES "public"."artists"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tracks" ADD CONSTRAINT "tracks_entity_fk" FOREIGN KEY ("id","entity_kind") REFERENCES "public"."entities"("id","kind") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "venues" ADD CONSTRAINT "venues_entity_fk" FOREIGN KEY ("id","entity_kind") REFERENCES "public"."entities"("id","kind") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dj_set_artists" ADD CONSTRAINT "dj_set_artists_dj_set_id_dj_sets_id_fk" FOREIGN KEY ("dj_set_id") REFERENCES "public"."dj_sets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dj_set_artists" ADD CONSTRAINT "dj_set_artists_artist_id_artists_id_fk" FOREIGN KEY ("artist_id") REFERENCES "public"."artists"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dj_sets" ADD CONSTRAINT "dj_sets_festival_edition_id_festival_editions_id_fk" FOREIGN KEY ("festival_edition_id") REFERENCES "public"."festival_editions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dj_sets" ADD CONSTRAINT "dj_sets_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dj_sets" ADD CONSTRAINT "dj_sets_stage_id_stages_id_fk" FOREIGN KEY ("stage_id") REFERENCES "public"."stages"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dj_sets" ADD CONSTRAINT "dj_sets_venue_id_venues_id_fk" FOREIGN KEY ("venue_id") REFERENCES "public"."venues"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dj_sets" ADD CONSTRAINT "dj_sets_entity_fk" FOREIGN KEY ("id","entity_kind") REFERENCES "public"."entities"("id","kind") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "set_sources" ADD CONSTRAINT "set_sources_dj_set_id_dj_sets_id_fk" FOREIGN KEY ("dj_set_id") REFERENCES "public"."dj_sets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tracklist_entries" ADD CONSTRAINT "tracklist_entries_dj_set_id_dj_sets_id_fk" FOREIGN KEY ("dj_set_id") REFERENCES "public"."dj_sets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tracklist_entries" ADD CONSTRAINT "tracklist_entries_track_id_tracks_id_fk" FOREIGN KEY ("track_id") REFERENCES "public"."tracks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "aliases_name_normalized_idx" ON "aliases" USING btree ("name_normalized");--> statement-breakpoint
CREATE INDEX "entities_kind_idx" ON "entities" USING btree ("kind");--> statement-breakpoint
CREATE INDEX "entities_merged_into_idx" ON "entities" USING btree ("merged_into_id");--> statement-breakpoint
CREATE INDEX "match_candidates_status_idx" ON "match_candidates" USING btree ("status","kind");--> statement-breakpoint
CREATE INDEX "artists_name_normalized_idx" ON "artists" USING btree ("name_normalized");--> statement-breakpoint
CREATE INDEX "artists_public_idx" ON "artists" USING btree ("visibility","indexable");--> statement-breakpoint
CREATE INDEX "events_name_normalized_idx" ON "events" USING btree ("name_normalized");--> statement-breakpoint
CREATE INDEX "events_venue_idx" ON "events" USING btree ("venue_id");--> statement-breakpoint
CREATE INDEX "festival_editions_festival_idx" ON "festival_editions" USING btree ("festival_id","year");--> statement-breakpoint
CREATE INDEX "festivals_name_normalized_idx" ON "festivals" USING btree ("name_normalized");--> statement-breakpoint
CREATE INDEX "track_artists_artist_idx" ON "track_artists" USING btree ("artist_id");--> statement-breakpoint
CREATE INDEX "tracks_title_normalized_idx" ON "tracks" USING btree ("title_normalized");--> statement-breakpoint
CREATE INDEX "venues_name_normalized_idx" ON "venues" USING btree ("name_normalized");--> statement-breakpoint
CREATE INDEX "dj_set_artists_artist_idx" ON "dj_set_artists" USING btree ("artist_id");--> statement-breakpoint
CREATE INDEX "dj_sets_public_idx" ON "dj_sets" USING btree ("visibility","indexable","published_at");--> statement-breakpoint
CREATE INDEX "dj_sets_title_normalized_idx" ON "dj_sets" USING btree ("display_title_normalized");--> statement-breakpoint
CREATE INDEX "dj_sets_festival_edition_idx" ON "dj_sets" USING btree ("festival_edition_id");--> statement-breakpoint
CREATE INDEX "dj_sets_event_idx" ON "dj_sets" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "set_sources_dj_set_idx" ON "set_sources" USING btree ("dj_set_id");--> statement-breakpoint
CREATE INDEX "tracklist_entries_track_idx" ON "tracklist_entries" USING btree ("track_id");--> statement-breakpoint
CREATE INDEX "tracklist_entries_set_start_idx" ON "tracklist_entries" USING btree ("dj_set_id","start_seconds");