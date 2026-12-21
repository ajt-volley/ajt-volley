-- Ce que Supabase fournit d'office et qu'un PostgreSQL nu n'a pas (tests seulement).
create schema if not exists extensions;
do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
grant usage on schema public, extensions to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;       -- comme Supabase
alter default privileges in schema public grant execute on functions to anon, authenticated;
do $$ begin create publication supabase_realtime; exception when duplicate_object then null; end $$;
