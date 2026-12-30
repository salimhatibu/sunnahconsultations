import { one, run, type D1 } from "./client.ts"

/** Counts one attempt in a fixed window. False once the limit is passed. */
export async function allow(db: D1, key: string, limit: number, windowSeconds: number, now = Date.now()): Promise<boolean> {
  const start = Math.floor(now / 1000 / windowSeconds) * windowSeconds
  const row = await one<{ count: number }>(db, `INSERT INTO rate_limit (key, window_start, count) VALUES (?1, ?2, 1) ON CONFLICT(key, window_start) DO UPDATE SET count = count + 1 RETURNING count`, key, start)
  return (row?.count ?? 1) <= limit
}
export const pruneLimits = (db: D1) => run(db, `DELETE FROM rate_limit WHERE window_start < ?1`, Math.floor(Date.now() / 1000) - 86_400)
