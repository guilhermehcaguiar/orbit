-- Privilégios mínimos do papel de runtime da API (NOSUPERUSER NOBYPASSRLS), reaplicados depois de cada migration.
-- Uso: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -v role=orbit_render_runtime -f apps/api/scripts/runtime-grants.sql
GRANT USAGE ON SCHEMA public TO :"role";
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_identities, public.subjects TO :"role";
GRANT SELECT, INSERT, UPDATE ON public.workspaces TO :"role";
