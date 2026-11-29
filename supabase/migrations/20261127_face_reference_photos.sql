-- Apply once in Supabase SQL Editor on an existing installation.
alter table public.students
  add column if not exists face_reference_photos jsonb not null default '[]'::jsonb;
