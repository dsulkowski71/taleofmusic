CREATE TABLE "set_genres" (
	"dj_set_id" uuid NOT NULL,
	"genre" varchar(40) NOT NULL,
	CONSTRAINT "set_genres_pk" PRIMARY KEY("dj_set_id","genre")
);
--> statement-breakpoint
ALTER TABLE "set_genres" ADD CONSTRAINT "set_genres_dj_set_id_dj_sets_id_fk" FOREIGN KEY ("dj_set_id") REFERENCES "public"."dj_sets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "set_genres_genre_idx" ON "set_genres" USING btree ("genre");