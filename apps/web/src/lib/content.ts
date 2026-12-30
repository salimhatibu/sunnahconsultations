import "server-only"
import { all, type D1 } from "@sc/db"

export type Faq = { id: string; question: string; answer: string }

export const listFaqs = (db: D1) => all<Faq>(db, `SELECT id, question, answer FROM faq WHERE active = 1 ORDER BY sort`)
export const minutes = (s: number | null) => (s ? `${Math.max(1, Math.round(s / 60))} min` : null)
export { chaptersOf, listRecordings, recordingBySlug, type Recording } from "@sc/db"
