CREATE TABLE "workspaces" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"document" jsonb NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "workspaces" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "workspaces" ADD CONSTRAINT "workspaces_user_id_user_identities_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user_identities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "workspace_owner" ON "workspaces" AS PERMISSIVE FOR ALL TO public USING ("workspaces"."user_id" = nullif(current_setting('orbit.user_id', true), '')::uuid) WITH CHECK ("workspaces"."user_id" = nullif(current_setting('orbit.user_id', true), '')::uuid);--> statement-breakpoint
ALTER TABLE "workspaces" FORCE ROW LEVEL SECURITY;
