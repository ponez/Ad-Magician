import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Pool } from "pg";

let initPromise: Promise<void> | null = null;

async function loadSchemaSql(): Promise<string> {
  // Kept as a .sql file so it’s easy to audit/edit.
  // In container builds, ensure the repo (or at least this file) is included.
  const schemaPath = path.join(process.cwd(), "app", "api", "_lib", "schema.sql");
  return await readFile(schemaPath, "utf8");
}

export async function ensureDbInitialized(pool: Pool): Promise<void> {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const sql = await loadSchemaSql();
    await pool.query(sql);
  })();

  return initPromise;
}


