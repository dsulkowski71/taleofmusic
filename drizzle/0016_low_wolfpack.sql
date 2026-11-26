CREATE TABLE "moment_plays" (
	"dj_set_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"day" date NOT NULL,
	"plays" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "moment_plays_pk" PRIMARY KEY("dj_set_id","position","day")
);
--> statement-breakpoint
ALTER TABLE "moment_plays" ADD CONSTRAINT "moment_plays_dj_set_id_dj_sets_id_fk" FOREIGN KEY ("dj_set_id") REFERENCES "public"."dj_sets"("id") ON DELETE cascade ON UPDATE no action;