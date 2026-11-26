CREATE TABLE "set_moments" (
	"dj_set_id" uuid NOT NULL,
	"seconds" integer NOT NULL,
	"asked" integer DEFAULT 0 NOT NULL,
	"loved" integer DEFAULT 0 NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "set_moments_pk" PRIMARY KEY("dj_set_id","seconds")
);
--> statement-breakpoint
ALTER TABLE "set_moments" ADD CONSTRAINT "set_moments_dj_set_id_dj_sets_id_fk" FOREIGN KEY ("dj_set_id") REFERENCES "public"."dj_sets"("id") ON DELETE cascade ON UPDATE no action;