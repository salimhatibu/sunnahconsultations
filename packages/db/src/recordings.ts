import { newId, slugify } from "@sc/shared"
import { all, iso, one, run, type D1 } from "./client.ts"
import type { CloudRecording, Realtime } from "./realtime.ts"
import { newVideoKey, videoKind, type Bucket } from "./videos.ts"

export type Recording = {
  id: string; slug: string; title: string; description: string; category: string; video_key: string | null; video_status: "none" | "uploading" | "processing" | "ready" | "error"
  duration_s: number | null; thumb_key: string | null; art: string | null; visibility: "public" | "unlisted" | "attendees"; in_library: number; status: "draft" | "published"
  is_sample: number; class_id: string | null; sort: number; section: "class" | "duroos"; series_id: string | null; episode: number | null; speaker: string; published_at: string | null; created_at: string; updated_at: string; rtk_id: string | null
}
export type Chapter = { start_s: number; title: string }

export const listRecordings = (db: D1, limit = 100) => all<Recording>(db, `SELECT * FROM recording WHERE section = 'class' AND status = 'published' AND in_library = 1 AND visibility <> 'unlisted' ORDER BY sort, published_at DESC LIMIT ?1`, limit)
export const recordingBySlug = (db: D1, slug: string) => one<Recording>(db, `SELECT * FROM recording WHERE slug = ?1 AND status = 'published'`, slug)
export const chaptersOf = (db: D1, id: string) => all<Chapter>(db, `SELECT start_s, title FROM recording_chapter WHERE recording_id = ?1 ORDER BY start_s`, id)

/** Attendee-only videos open for a class ticket, or for a signed-in customer whose confirmed email was registered. */
export async function mayWatch(db: D1, r: Recording, who: { ticket?: string; email?: string | null }): Promise<boolean> {
  if (r.visibility !== "attendees") return true
  if (!r.class_id) return false
  return Boolean(await one(db, `SELECT 1 AS x FROM class_registration WHERE class_id = ?1 AND status = 'registered' AND (join_token = ?2 OR email = ?3)`, r.class_id, who.ticket ?? "", who.email ?? ""))
}

export async function addClassRecording(db: D1, c: { id: string; title: string; poster_key: string | null }, rtkId: string): Promise<void> {
  const id = newId("rec"), at = iso()
  await run(db, `INSERT INTO recording (id, slug, title, thumb_key, class_id, rtk_id, video_status, visibility, status, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 'processing', 'attendees', 'draft', ?7, ?7)`,
    id, `${slugify(c.title)}-${id.slice(-6)}`, c.title, c.poster_key, c.id, rtkId, at)
}

/** Gives a recording its video, takes it off the website until it is published again, and clears away the old file. */
export async function setVideo(db: D1, bucket: Bucket, id: string, key: string, seconds: number | null): Promise<boolean> {
  const before = await one<Recording>(db, `SELECT * FROM recording WHERE id = ?1`, id)
  if (!before || !(await run(db, `UPDATE recording SET video_key = ?2, video_status = 'ready', duration_s = ?3, status = 'draft', updated_at = ?4 WHERE id = ?1`, id, key, seconds, iso()))) return false
  if (before.video_key && before.video_key !== key) await bucket.delete(before.video_key)
  return true
}

/** Moves finished cloud recordings into our own storage. RealtimeKit deletes its copy after seven days. */
export async function importRecordings(db: D1, rt: Realtime, bucket: Bucket, download: typeof fetch = fetch, now = Date.now()): Promise<number> {
  let n = 0, failure: unknown
  // A copy that was cut off is tried again after half an hour.
  const stale = iso(now - 30 * 60_000)
  // RealtimeKit keeps its copy for seven days. After eight there is nothing left to fetch.
  const expired = iso(now - 8 * 86_400_000)
  const waiting = `rtk_id IS NOT NULL AND video_key IS NULL AND (video_status = 'processing' OR (video_status = 'uploading' AND updated_at < ?1))`
  const giveUp = (r: Recording) => r.created_at < expired ? run(db, `UPDATE recording SET video_status = 'error', updated_at = ?2 WHERE id = ?1 AND video_key IS NULL`, r.id, iso(now)) : null
  // Each one is handled on its own, so a recording that fails never holds up those behind it. At most three are copied in one run.
  for (const r of await all<Recording>(db, `SELECT * FROM recording WHERE ${waiting} ORDER BY created_at LIMIT 20`, stale)) {
    if (n >= 3) break
    let cloud: CloudRecording
    try {
      cloud = await rt.getRecording(r.rtk_id as string)
    } catch (error) {
      failure ??= error
      await giveUp(r)
      continue
    }
    if (cloud.status === "ERRORED") await run(db, `UPDATE recording SET video_status = 'error', updated_at = ?2 WHERE id = ?1`, r.id, iso())
    if (cloud.status !== "UPLOADED" || !cloud.download_url) {
      await giveUp(r)
      continue
    }
    // Claimed first, so two overlapping runs never copy one video twice.
    if (!(await run(db, `UPDATE recording SET video_status = 'uploading', updated_at = ?3 WHERE id = ?2 AND ${waiting}`, stale, r.id, iso()))) continue
    let key = newVideoKey("mp4")
    try {
      const res = await download(cloud.download_url)
      if (!res.ok || !res.body) throw new Error(`The recording could not be fetched (${res.status}).`)
      if (new URL(cloud.download_url).pathname.endsWith(".webm")) key = newVideoKey("webm")
      await bucket.put(key, res.body)
      const start = await bucket.get(key, { range: { offset: 0, length: 16 } })
      if (!start || !videoKind(new Uint8Array(await start.arrayBuffer()))) throw new Error("The recording isn’t a video.")
      // Someone may have uploaded their own copy meanwhile. Theirs is kept.
      if (await run(db, `UPDATE recording SET video_key = ?2, video_status = 'ready', duration_s = ?3, updated_at = ?4 WHERE id = ?1 AND video_key IS NULL`, r.id, key, cloud.recording_duration ? Math.round(cloud.recording_duration) : null, iso())) n++
      else await bucket.delete(key)
    } catch (error) {
      await bucket.delete(key).catch(() => {})
      await run(db, `UPDATE recording SET video_status = 'processing' WHERE id = ?1 AND video_status = 'uploading'`, r.id)
      failure ??= error
      await giveUp(r)
    }
  }
  if (failure) throw failure
  return n
}
