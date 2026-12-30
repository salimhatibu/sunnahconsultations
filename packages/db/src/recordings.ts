import { newId, slugify } from "@sc/shared"
import { all, iso, one, run, type D1 } from "./client.ts"
import type { Realtime } from "./realtime.ts"
import type { Stream } from "./stream.ts"

export type Recording = {
  id: string; slug: string; title: string; description: string; category: string; stream_uid: string | null; stream_status: "none" | "uploading" | "processing" | "ready" | "error"
  duration_s: number | null; thumb_key: string | null; art: string | null; visibility: "public" | "unlisted" | "attendees"; in_library: number; status: "draft" | "published"
  is_sample: number; class_id: string | null; sort: number; published_at: string | null; created_at: string; updated_at: string; rtk_id: string | null
}
export type Chapter = { start_s: number; title: string }

export const listRecordings = (db: D1, limit = 100) => all<Recording>(db, `SELECT * FROM recording WHERE status = 'published' AND in_library = 1 AND visibility <> 'unlisted' ORDER BY sort, published_at DESC LIMIT ?1`, limit)
export const recordingBySlug = (db: D1, slug: string) => one<Recording>(db, `SELECT * FROM recording WHERE slug = ?1 AND status = 'published'`, slug)
export const chaptersOf = (db: D1, id: string) => all<Chapter>(db, `SELECT start_s, title FROM recording_chapter WHERE recording_id = ?1 ORDER BY start_s`, id)

/** Attendee-only videos open for a class ticket, or for a signed-in customer whose confirmed email was registered. */
export async function mayWatch(db: D1, r: Recording, who: { ticket?: string; email?: string | null }): Promise<boolean> {
  if (r.visibility !== "attendees") return true
  if (!r.class_id) return false
  return Boolean(await one(db, `SELECT 1 AS x FROM class_registration WHERE class_id = ?1 AND status = 'registered' AND (join_token = ?2 OR email = ?3)`, r.class_id, who.ticket ?? "", who.email ?? ""))
}
/** Only finished, published videos that anyone may see play without a signed link. */
export const isLocked = (r: Pick<Recording, "visibility" | "status">) => r.status !== "published" || r.visibility === "attendees"

export async function addClassRecording(db: D1, c: { id: string; title: string; poster_key: string | null }, rtkId: string): Promise<void> {
  const id = newId("rec"), at = iso()
  await run(db, `INSERT INTO recording (id, slug, title, thumb_key, class_id, rtk_id, stream_status, visibility, status, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 'processing', 'attendees', 'draft', ?7, ?7)`,
    id, `${slugify(c.title)}-${id.slice(-6)}`, c.title, c.poster_key, c.id, rtkId, at)
}

/** Moves finished cloud recordings into Stream. RealtimeKit deletes its copy after seven days. */
export async function importRecordings(db: D1, rt: Realtime, stream: Stream, origins: string[]): Promise<number> {
  let n = 0
  for (const r of await all<Recording>(db, `SELECT * FROM recording WHERE rtk_id IS NOT NULL AND stream_uid IS NULL AND stream_status = 'processing' LIMIT 5`)) {
    const cloud = await rt.getRecording(r.rtk_id as string)
    if (cloud.status === "ERRORED") await run(db, `UPDATE recording SET stream_status = 'error', updated_at = ?2 WHERE id = ?1`, r.id, iso())
    if (cloud.status !== "UPLOADED" || !cloud.download_url) continue
    // Claimed first, so two overlapping runs never copy one video twice.
    if (!(await run(db, `UPDATE recording SET stream_status = 'uploading' WHERE id = ?1 AND stream_status = 'processing'`, r.id))) continue
    try {
      await run(db, `UPDATE recording SET stream_uid = ?2, stream_status = 'processing', updated_at = ?3 WHERE id = ?1`, r.id, await stream.copy(cloud.download_url, r.title, origins), iso())
      n++
    } catch (error) {
      await run(db, `UPDATE recording SET stream_status = 'processing' WHERE id = ?1`, r.id)
      throw error
    }
  }
  return n
}
export async function refreshVideo(db: D1, stream: Stream, r: Pick<Recording, "id" | "stream_uid">): Promise<void> {
  if (!r.stream_uid) return
  const v = await stream.video(r.stream_uid)
  const state = v.readyToStream ? "ready" : v.status.state === "error" ? "error" : v.status.state === "pendingupload" ? "uploading" : "processing"
  await run(db, `UPDATE recording SET stream_status = ?2, duration_s = CASE WHEN ?3 > 0 THEN ?3 ELSE duration_s END WHERE id = ?1`, r.id, state, Math.round(v.duration))
}
export async function refreshVideos(db: D1, stream: Stream): Promise<number> {
  const waiting = await all<Recording>(db, `SELECT * FROM recording WHERE stream_uid IS NOT NULL AND stream_status IN ('uploading','processing') ORDER BY updated_at DESC LIMIT 20`)
  for (const r of waiting) await refreshVideo(db, stream, r)
  return waiting.length
}
