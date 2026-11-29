-- Normalize face_reference_photos to the JSONB schema used by the application.
-- Safe when the column is absent, already JSONB, or was created as text[] by
-- an earlier version of the reference-photo migration.
alter table public.students
  add column if not exists face_reference_photos jsonb not null default '[]'::jsonb;

do $$
declare
  column_type text;
begin
  select data_type into column_type
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'students'
    and column_name = 'face_reference_photos';

  if column_type <> 'jsonb' then
    alter table public.students alter column face_reference_photos drop default;
    alter table public.students alter column face_reference_photos type jsonb
      using to_jsonb(face_reference_photos);
  end if;
end $$;

update public.students set face_reference_photos = '[]'::jsonb where face_reference_photos is null;
alter table public.students alter column face_reference_photos set default '[]'::jsonb;
alter table public.students alter column face_reference_photos set not null;
