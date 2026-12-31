/**
 * The slice of the D1 API this package uses. A real `D1Database` satisfies it,
 * and so does the test double in ../test.
 */
export type D1Statement = {
  bind(...values: unknown[]): D1Statement
  first<T>(): Promise<T | null>
  all<T>(): Promise<{ results: T[] }>
  run(): Promise<{ meta: { changes: number } }>
}
export type D1 = {
  prepare(query: string): D1Statement
  batch(statements: D1Statement[]): Promise<{ meta: { changes: number } }[]>
}

export const iso = (at: Date | number = Date.now()) => new Date(at).toISOString()

export async function all<T>(db: D1, sql: string, ...args: unknown[]): Promise<T[]> {
  return (await db.prepare(sql).bind(...args).all<T>()).results
}
export const one = <T>(db: D1, sql: string, ...args: unknown[]) => db.prepare(sql).bind(...args).first<T>()
/** Runs one write and says how many rows it changed, which is how a conditional update reports success. */
export async function run(db: D1, sql: string, ...args: unknown[]): Promise<number> {
  return (await db.prepare(sql).bind(...args).run()).meta.changes
}
export const isUniqueError = (error: unknown) => /UNIQUE constraint failed/i.test(String((error as Error)?.message ?? error))
