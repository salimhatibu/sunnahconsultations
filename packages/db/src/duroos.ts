import { all, one, run, type D1 } from "./client.ts"
import type { Recording } from "./recordings.ts"

export type Series = { id: string; slug: string; title: string; description: string; cover_key: string | null; sort: number; created_at: string; updated_at: string }

const LIVE = `section = 'duroos' AND status = 'published' AND visibility = 'public'`
// Listening order: numbered lessons first, then the rest by when they came out.
const ORDER = `episode IS NULL, episode, published_at, created_at`

/** Series with at least one published lesson, newest first. */
export const listSeries = (db: D1) => all<Series & { lessons: number }>(db,
  `SELECT s.*, COUNT(r.id) AS lessons FROM series s JOIN recording r ON r.series_id = s.id AND r.section = 'duroos' AND r.status = 'published' AND r.visibility = 'public' GROUP BY s.id ORDER BY s.sort, s.created_at DESC`)
export const listAllSeries = (db: D1) => all<Series>(db, `SELECT * FROM series ORDER BY sort, created_at DESC`)
export const seriesBySlug = (db: D1, slug: string) => one<Series>(db, `SELECT * FROM series WHERE slug = ?1`, slug)
export const seriesById = (db: D1, id: string) => one<Series>(db, `SELECT * FROM series WHERE id = ?1`, id)
export const lessonsInSeries = (db: D1, id: string) => all<Recording>(db, `SELECT * FROM recording WHERE series_id = ?1 AND ${LIVE} ORDER BY ${ORDER}`, id)
/** Published lessons that belong to no series. */
export const singleLessons = (db: D1) => all<Recording>(db, `SELECT * FROM recording WHERE ${LIVE} AND series_id IS NULL ORDER BY published_at DESC LIMIT 200`)
export const allLessons = (db: D1) => all<Recording>(db, `SELECT * FROM recording WHERE ${LIVE} ORDER BY published_at DESC LIMIT 500`)
/** Deleting a series leaves its lessons, on their own. */
export const deleteSeries = async (db: D1, id: string) => {
  await run(db, `UPDATE recording SET series_id = NULL WHERE series_id = ?1`, id)
  await run(db, `DELETE FROM series WHERE id = ?1`, id)
}
