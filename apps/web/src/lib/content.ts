import "server-only"
import { all, one, type D1 } from "@sc/db"

export type Recording = {
  id: string; slug: string; title: string; description: string; category: string; stream_uid: string | null; stream_status: string; duration_s: number | null
  thumb_key: string | null; art: string | null; visibility: "public" | "unlisted" | "attendees"; class_id: string | null; is_sample: number
}
export type Faq = { id: string; question: string; answer: string }

export const listRecordings = (db: D1, limit = 100) => all<Recording>(db, `SELECT * FROM recording WHERE status = 'published' AND in_library = 1 AND visibility <> 'unlisted' ORDER BY sort, published_at DESC LIMIT ?1`, limit)
export const recordingBySlug = (db: D1, slug: string) => one<Recording>(db, `SELECT * FROM recording WHERE slug = ?1 AND status = 'published'`, slug)
export const chaptersOf = (db: D1, id: string) => all<{ start_s: number; title: string }>(db, `SELECT start_s, title FROM recording_chapter WHERE recording_id = ?1 ORDER BY start_s`, id)
export const listFaqs = (db: D1) => all<Faq>(db, `SELECT id, question, answer FROM faq WHERE active = 1 ORDER BY sort`)
export const minutes = (s: number | null) => (s ? `${Math.max(1, Math.round(s / 60))} min` : null)
