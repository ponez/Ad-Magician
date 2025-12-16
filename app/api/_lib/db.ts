import { Pool } from "pg";
import { ensureDbInitialized } from "./initDb";

// PostgreSQL connection pool (singleton)
let pool: Pool | null = null;

export function getDbPool(): Pool {
  if (pool) return pool;

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL environment variable is required");
  }

  pool = new Pool({
    connectionString: databaseUrl,
    // Connection pool settings for containerized environments
    max: 20, // Maximum number of clients in the pool
    idleTimeoutMillis: 30000, // Close idle clients after 30 seconds
    connectionTimeoutMillis: 2000, // Return an error after 2 seconds if connection cannot be established
  });

  // Handle pool errors
  pool.on("error", (err) => {
    console.error("Unexpected error on idle client", err);
  });

  return pool;
}

// Helper to run a query with error handling
export async function query<T = any>(text: string, params?: any[]): Promise<T[]> {
  const db = getDbPool();
  await ensureDbInitialized(db);
  try {
    const result = await db.query(text, params);
    return result.rows as T[];
  } catch (err) {
    console.error("Database query error:", err);
    throw err;
  }
}

// Helper to run a query and return a single row
export async function queryOne<T = any>(text: string, params?: any[]): Promise<T | null> {
  const rows = await query<T>(text, params);
  return rows.length > 0 ? rows[0] : null;
}

