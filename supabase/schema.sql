-- Run once in the Supabase SQL Editor before starting the backend.
create extension if not exists pgcrypto;

create table if not exists public.teachers (
  id uuid primary key default gen_random_uuid(),
  username text not null unique,
  password text not null,
  subject text not null,
  subjects jsonb not null default '[]'::jsonb constraint teachers_subjects_array_check check (jsonb_typeof(subjects)='array'),
  email text,
  display_name text,
  class_name text not null,
  section text not null,
  created_at timestamptz not null default now()
);

alter table public.teachers add column if not exists subjects jsonb not null default '[]'::jsonb;
alter table public.teachers add column if not exists email text;
alter table public.teachers add column if not exists display_name text;
update public.teachers set subjects=jsonb_build_array(subject) where subjects='[]'::jsonb and nullif(trim(subject),'') is not null;

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  class_name text not null,
  section text not null,
  register_no text not null unique,
  username text not null unique,
  password text not null,
  photo text not null,
  face_reference_photos jsonb not null default '[]'::jsonb,
  face_recognition_consent boolean not null default false,
  created_at timestamptz not null default now()
);

-- Safe to run on existing installations; students must opt in before matching.
alter table public.students add column if not exists face_recognition_consent boolean not null default false;
alter table public.students add column if not exists face_reference_photos jsonb not null default '[]'::jsonb;

create table if not exists public.teacher_students (
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (teacher_id, student_id)
);

create index if not exists teacher_students_student_idx on public.teacher_students(student_id);
create index if not exists students_class_section_idx on public.students(class_name, section);

create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  date date not null,
  subject text not null,
  present boolean not null default false,
  created_at timestamptz not null default now(),
  unique (student_id, date, subject)
);

create index if not exists attendance_date_idx on public.attendance(date);

-- Teacher approval and face-to-student corrections for class-photo attendance.
-- Stores review metadata only; no group photo, face crop, or embedding is saved.
create table if not exists public.class_photo_attendance_reviews (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers(id) on delete restrict,
  class_name text not null,
  section text not null,
  subject text not null,
  date date not null,
  review jsonb not null default '[]'::jsonb,
  approved_student_ids uuid[] not null,
  source text not null default 'class_photo',
  session_id uuid,
  created_at timestamptz not null default now()
);
alter table public.class_photo_attendance_reviews add column if not exists source text not null default 'class_photo';
alter table public.class_photo_attendance_reviews add column if not exists session_id uuid;
do $$ begin
  if not exists (select 1 from pg_constraint where conname='attendance_review_source_check' and conrelid='public.class_photo_attendance_reviews'::regclass) then
    alter table public.class_photo_attendance_reviews add constraint attendance_review_source_check check (source in ('class_photo','webcam','manual'));
  end if;
end $$;
create unique index if not exists class_photo_reviews_session_idx on public.class_photo_attendance_reviews(session_id) where session_id is not null;
create index if not exists class_photo_reviews_teacher_date_idx on public.class_photo_attendance_reviews(teacher_id, date);
alter table public.class_photo_attendance_reviews enable row level security;

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null,
  sender_role text not null check (sender_role in ('student', 'teacher')),
  receiver_id uuid not null,
  receiver_role text not null check (receiver_role in ('student', 'teacher')),
  content text not null check (char_length(content) between 1 and 4000),
  timestamp timestamptz not null default now(),
  read boolean not null default false,
  check (sender_id <> receiver_id)
);

create index if not exists chat_conversation_time_idx on public.chat_messages(sender_id, receiver_id, timestamp);
create index if not exists chat_unread_idx on public.chat_messages(receiver_id, sender_id) where read = false;

-- The backend connects with its server-only DATABASE_URL. Keep RLS enabled so
-- browser/API-key access cannot bypass the Express authorization checks.
alter table public.teachers enable row level security;
alter table public.students enable row level security;
alter table public.teacher_students enable row level security;
alter table public.attendance enable row level security;
alter table public.chat_messages enable row level security;

create table if not exists public.attendance_email_deliveries (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers(id) on delete restrict,
  class_name text not null,
  section text not null,
  subject text not null,
  attendance_date date not null,
  recipient text,
  status text not null check (status in ('sending', 'sent', 'failed', 'skipped')),
  attempts integer not null default 1 check (attempts > 0),
  provider_message_id text,
  provider_response jsonb,
  error_text text,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  unique (teacher_id, class_name, section, subject, attendance_date)
);
create index if not exists attendance_email_deliveries_date_idx on public.attendance_email_deliveries(attendance_date,status);
alter table public.attendance_email_deliveries enable row level security;



