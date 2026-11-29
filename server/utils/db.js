import pg from "pg";

const { Pool } = pg;
let pool;

export const getPool = () => {
  if (!pool) {
    if (!process.env.DATABASE_URL) {
      throw new Error("DATABASE_URL must be set to your Supabase Postgres connection string");
    }
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.DATABASE_SSL === "false" ? false : { rejectUnauthorized: false },
      max: Number(process.env.DATABASE_POOL_SIZE || 10),
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 30000,
    });
  }
  return pool;
};

export const query = async (text, values = []) => (await getPool().query(text, values)).rows;

export const connectDB = async () => {
  const rows = await query(
    "select to_regclass('public.teachers') as teachers, to_regclass('public.students') as students, to_regclass('public.teacher_students') as teacher_students, to_regclass('public.attendance') as attendance, to_regclass('public.chat_messages') as chat_messages"
  );
  if (Object.values(rows[0]).some((table) => table === null)) {
    throw new Error("Supabase tables are missing. Run supabase/schema.sql in the Supabase SQL Editor first.");
  }
  const reviewColumns = await query("select column_name from information_schema.columns where table_schema='public' and table_name='class_photo_attendance_reviews'");
  const columns = new Set(reviewColumns.map((column) => column.column_name));
  if (!columns.has("source") || !columns.has("session_id")) {
    throw new Error("Attendance approval audit columns are missing. Run the latest supabase/schema.sql migration first.");
  }
  const emailSchema = await query("select to_regclass('public.attendance_email_deliveries') as deliveries, exists(select 1 from information_schema.columns where table_schema='public' and table_name='teachers' and column_name='email') as teacher_email");
  if (!emailSchema[0]?.deliveries || !emailSchema[0]?.teacher_email) {
    throw new Error("Daily attendance email schema is missing. Run supabase/migrations/20261128_daily_attendance_email.sql in Supabase first.");
  }
  console.log("Supabase Postgres connected successfully");
};

export const disconnectDB = async () => {
  if (pool) {
    await pool.end();
    pool = undefined;
  }
};

export const withTransaction = async (callback) => {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await callback(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};
