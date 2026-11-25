CREATE TYPE "public"."report_reason" AS ENUM('copyright', 'wrong_information', 'personal_data', 'abuse', 'other');--> statement-breakpoint
CREATE TYPE "public"."report_status" AS ENUM('open', 'resolved', 'dismissed');--> statement-breakpoint
CREATE TABLE "content_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reason" "report_reason" NOT NULL,
	"page_path" varchar(500) NOT NULL,
	"details" varchar(4000) NOT NULL,
	"contact_email" varchar(254),
	"reporter_name" varchar(120),
	"user_id" uuid,
	"status" "report_status" DEFAULT 'open' NOT NULL,
	"resolution_note" varchar(1000),
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "content_reports_path" CHECK ("content_reports"."page_path" ~ '^/')
);
--> statement-breakpoint
ALTER TABLE "content_reports" ADD CONSTRAINT "content_reports_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "content_reports_status_idx" ON "content_reports" USING btree ("status","created_at");