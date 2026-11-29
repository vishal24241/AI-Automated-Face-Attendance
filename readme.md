# Face Recognition Attendance System

An attendance application with teacher and student portals, Supabase Postgres-backed accounts and records, manual attendance approval, and class-photo face recognition.

## Features

- Teacher and student JWT login
- Student roster and face-photo registration
- Teacher-reviewed class-photo face recognition
- Student attendance history and statistics
- Date-filtered Excel reports

## Technology

- **Frontend:** React 18, TypeScript, Tailwind CSS, Framer Motion, Axios, Socket.IO Client
- **Backend:** Node.js, Express, Supabase Postgres, JWT, Socket.IO
- **Class-photo recognition:** Python, OpenCV, `face-recognition`

## Requirements

- Node.js 20.19+ (or 22.12+), required by the installed Vite 7 toolchain
- Python 3.10 or 3.11
- A Supabase project with its Postgres connection string
- Consent-scoped reference photos for class-photo recognition

The guide's Node.js 16+ baseline is below Vite 7's runtime requirement; install a supported Node.js version above for this project.

## Install

Run commands from the repository root.

```bash
npm install
python -m venv .venv
```

Activate the Python environment:

```powershell
.\.venv\Scripts\Activate.ps1
```

```bash
source .venv/bin/activate
```

Install the AI requirements:

```bash
python -m pip install -r ai/requirements.txt
```

Create a Supabase project, then open **Project Settings → Database** and copy its Postgres connection string. For a long-running Node server, use the session pooler connection string if your network cannot reach the direct database host. Replace `[YOUR-PASSWORD]` in the URI with your database password (URL-encode special characters). Keep the URI server-side; never put it in a `VITE_` variable or commit it.

Apply the database schema once: open the Supabase **SQL Editor**, paste the contents of `supabase/schema.sql`, and run it. The backend connects with `pg` over TLS and uses its server-only database credential; the browser continues to call the Express API.

If you already have records in MongoDB, back up that database and set `LEGACY_MONGODB_URI` in `.env` to its connection string. Run `npm run migrate:mongo` once before starting the new backend. The importer carries teachers, students, teacher rosters, attendance, and chat messages to Postgres; it leaves MongoDB unchanged and can be rerun safely. Remove `LEGACY_MONGODB_URI` after migration. If you have no existing MongoDB data, skip this step.

Create a root `.env` file with the following settings. Use a unique, random `JWT_SECRET`; do not commit this file.

```dotenv
DATABASE_URL=postgresql://postgres:[YOUR-PASSWORD]@db.[YOUR-PROJECT-REF].supabase.co:5432/postgres
DATABASE_POOL_SIZE=10
JWT_SECRET=replace-with-a-long-random-secret
CLIENT_URL=http://localhost:5173
PORT=3000
VITE_API_URL=http://localhost:3000/api
TEACHER_RECOVERY_KEY=use-a-separate-random-secret-with-at-least-32-characters
```

The teacher password recovery form requires `TEACHER_RECOVERY_KEY`. Generate a unique key and keep it private; share it only with teachers who need to recover an account. For example, in PowerShell:

```powershell
[Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
```

Put the generated value in `.env` as `TEACHER_RECOVERY_KEY`, then restart the backend. The reset form verifies the teacher ID and key, limits failed attempts, and requires a new password of at least 12 characters.

If the `python` command does not point to the environment containing the AI packages, set `PYTHON_EXECUTABLE` to that environment's Python executable in `.env`.

## Manual Attendance and Daily Email

Manual Attendance is available from the teacher dashboard. Mark each student Present or Absent, review the summary, and confirm before saving. Pending students are omitted from the approval request and are not written as absent.

For daily email reports, run `supabase/migrations/20261128_daily_attendance_email.sql` in the Supabase SQL Editor. The migration adds teacher email/display-name fields and an RLS-protected delivery log. The backend sends only for groups with an attendance approval record, at `0 19 * * *` in `Asia/Kolkata`, and uses a unique delivery key to prevent duplicate sends. Set these server-only values in `.env` and restart the backend:

```dotenv
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-smtp-username
SMTP_PASSWORD=your-smtp-password
EMAIL_FROM=attendance@example.edu
```

Teachers set their recipient email and display name on **Academic Management → Daily report email**. Missing or invalid addresses and provider failures are written to `attendance_email_deliveries`; check those records when diagnosing delivery. Do not put SMTP values in `VITE_` variables.

Run the JavaScript checks with `node --test tests/*.test.js` and Python checks with `python -m unittest discover -s tests -p "test_*.py"`.

## Create a Teacher Account

There are no default credentials. Set the initial account values in your current shell and run the setup command. Password input below is hidden and the values are removed from the shell environment afterward.

Windows PowerShell:

```powershell
$env:INITIAL_TEACHER_USERNAME = Read-Host "Teacher username"
$env:INITIAL_TEACHER_SUBJECT = Read-Host "Teaching subject"
$securePassword = Read-Host "Teacher password (12+ characters)" -AsSecureString
$env:INITIAL_TEACHER_PASSWORD = [System.Net.NetworkCredential]::new("", $securePassword).Password
npm run create:teacher
Remove-Item Env:INITIAL_TEACHER_USERNAME, Env:INITIAL_TEACHER_SUBJECT, Env:INITIAL_TEACHER_PASSWORD
```

macOS/Linux:

```bash
read -r -p "Teacher username: " INITIAL_TEACHER_USERNAME
read -r -p "Teaching subject: " INITIAL_TEACHER_SUBJECT
read -r -s -p "Teacher password (12+ characters): " INITIAL_TEACHER_PASSWORD
printf '\n'
export INITIAL_TEACHER_USERNAME INITIAL_TEACHER_SUBJECT INITIAL_TEACHER_PASSWORD
npm run create:teacher
unset INITIAL_TEACHER_USERNAME INITIAL_TEACHER_SUBJECT INITIAL_TEACHER_PASSWORD
```

## Run

Run the backend and frontend in separate terminals, both from the repository root:

```bash
npm run server
```

```bash
npm run dev
```

Open `http://localhost:5173`. The backend health endpoint is `http://localhost:3000/api/health`.

## Use

1. Sign in through the teacher portal.
2. Add students with unique registration numbers and consented reference photos.
3. Use Manual Attendance for a roll call, or submit a group photograph through Class Photo Attendance. Review the results and approve before saving.
4. Use Attendance Reports to filter or download saved records.
5. Students can sign in with the credentials created by their teacher and view attendance history.


