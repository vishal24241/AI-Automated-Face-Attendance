-- Apply in the Supabase SQL Editor before deploying the email-enabled backend.
alter table public.teachers add column if not exists email text;
alter table public.teachers add column if not exists display_name text;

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

create index if not exists attendance_email_deliveries_date_idx
  on public.attendance_email_deliveries(attendance_date, status);
alter table public.attendance_email_deliveries enable row level security;
