CREATE TABLE "id_requests" (
	"dj_set_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"asks" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "id_requests_pk" PRIMARY KEY("dj_set_id","position")
);
--> statement-breakpoint
ALTER TABLE "id_requests" ADD CONSTRAINT "id_requests_dj_set_id_dj_sets_id_fk" FOREIGN KEY ("dj_set_id") REFERENCES "public"."dj_sets"("id") ON DELETE cascade ON UPDATE no action;