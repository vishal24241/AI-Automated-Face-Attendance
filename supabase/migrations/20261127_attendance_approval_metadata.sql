-- Apply once on existing Supabase projects before starting the updated backend.
alter table public.class_photo_attendance_reviews
  add column if not exists source text not null default 'class_photo';

alter table public.class_photo_attendance_reviews
  add column if not exists session_id uuid;

do $$ begin
  if not exists (
    select 1 from pg_constraint
    where conname='attendance_review_source_check'
      and conrelid='public.class_photo_attendance_reviews'::regclass
  ) then
    alter table public.class_photo_attendance_reviews
      add constraint attendance_review_source_check
      check (source in ('class_photo','webcam','manual'));
  end if;
end $$;

create unique index if not exists class_photo_reviews_session_idx
  on public.class_photo_attendance_reviews(session_id)
  where session_id is not null;
