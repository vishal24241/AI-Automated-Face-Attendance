-- Apply once in Supabase SQL Editor on an existing installation.
-- Review metadata only: this table does not contain images, crops, or embeddings.
create table if not exists public.class_photo_attendance_reviews (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers(id) on delete restrict,
  class_name text not null,
  section text not null,
  subject text not null,
  date date not null,
  review jsonb not null default '[]'::jsonb,
  approved_student_ids uuid[] not null,
  created_at timestamptz not null default now()
);
create index if not exists class_photo_reviews_teacher_date_idx on public.class_photo_attendance_reviews(teacher_id, date);
alter table public.class_photo_attendance_reviews enable row level security;
