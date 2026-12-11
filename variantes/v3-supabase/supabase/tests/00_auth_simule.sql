-- Simule ce que Supabase fournit (schéma auth, rôles anon et authenticated) pour tester les migrations sur un
-- PostgreSQL ordinaire. À ne jamais appliquer sur Supabase. Le compte « connecté » se choisit avec
--   select set_config('request.jwt.claims', '{"email":"marie@exemple.fr"}', false);  (vide = non connecté)
create schema auth;
create function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
$$;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;
grant usage on schema public, auth to anon, authenticated;
grant execute on function auth.jwt() to anon, authenticated;
