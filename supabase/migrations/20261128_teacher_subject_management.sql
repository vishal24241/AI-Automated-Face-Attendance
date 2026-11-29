alter table public.teachers
  add column if not exists subjects jsonb not null default '[]'::jsonb;

update public.teachers
set subjects=jsonb_build_array(subject)
where subjects='[]'::jsonb and nullif(trim(subject),'') is not null;

do $$ begin
  if not exists (
    select 1 from pg_constraint
    where conname='teachers_subjects_array_check'
      and conrelid='public.teachers'::regclass
  ) then
    alter table public.teachers
      add constraint teachers_subjects_array_check check (jsonb_typeof(subjects)='array');
  end if;
end $$;
