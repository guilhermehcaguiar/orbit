ALTER TABLE "subjects" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "user_identities" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "subject_owner" ON "subjects" AS PERMISSIVE FOR ALL TO public USING ("subjects"."user_id" = nullif(current_setting('orbit.user_id', true), '')::uuid) WITH CHECK ("subjects"."user_id" = nullif(current_setting('orbit.user_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "identity_owner" ON "user_identities" AS PERMISSIVE FOR ALL TO public USING ("user_identities"."issuer" = current_setting('orbit.issuer', true) AND "user_identities"."external_id" = current_setting('orbit.subject', true)) WITH CHECK ("user_identities"."issuer" = current_setting('orbit.issuer', true) AND "user_identities"."external_id" = current_setting('orbit.subject', true));
--> statement-breakpoint
ALTER TABLE "subjects" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "user_identities" FORCE ROW LEVEL SECURITY;
