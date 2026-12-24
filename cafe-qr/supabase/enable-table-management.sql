-- Run once in the Supabase SQL Editor if schema.sql was installed before
-- the owner dashboard gained table setup controls.
grant insert on public.cafe_tables to authenticated;
