CREATE TABLE "found_sets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_id" uuid,
	"platform" "source_platform" NOT NULL,
	"external_id" varchar(300) NOT NULL,
	"url" text NOT NULL,
	"title" varchar(500),
	"status" varchar(20) DEFAULT 'new' NOT NULL,
	"reason" text,
	"tracks" integer DEFAULT 0 NOT NULL,
	"named_tracks" integer DEFAULT 0 NOT NULL,
	"checks" integer DEFAULT 0 NOT NULL,
	"dj_set_id" uuid,
	"found_at" timestamp with time zone DEFAULT now() NOT NULL,
	"checked_at" timestamp with time zone,
	CONSTRAINT "found_sets_platform_external" UNIQUE("platform","external_id")
);
--> statement-breakpoint
CREATE TABLE "watch_sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"platform" "source_platform" NOT NULL,
	"handle" varchar(200) NOT NULL,
	"label" varchar(200) NOT NULL,
	"auto_publish" boolean DEFAULT false NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"last_checked_at" timestamp with time zone,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "watch_sources_platform_handle" UNIQUE("platform","handle")
);
--> statement-breakpoint
ALTER TABLE "found_sets" ADD CONSTRAINT "found_sets_source_id_watch_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."watch_sources"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "found_sets" ADD CONSTRAINT "found_sets_dj_set_id_dj_sets_id_fk" FOREIGN KEY ("dj_set_id") REFERENCES "public"."dj_sets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "found_sets_status_idx" ON "found_sets" USING btree ("status","checked_at");