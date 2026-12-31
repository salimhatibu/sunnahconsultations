import assert from "node:assert/strict"
import { test } from "node:test"
import { deleteSeries, isAudioKey, isVideoKey, lessonsInSeries, listRecordings, listSeries, newVideoKey, recordingBySlug, run, saveRecording, saveSeries, singleLessons, videoKind, type RecordingInput } from "../src/index.ts"
import { freshDb } from "./harness.ts"

const base: RecordingInput = { title: "A lesson", description: "", category: "", thumb_key: null, visibility: "attendees", class_id: null, in_library: false, chapters: [] }
const withFile = async (db: Awaited<ReturnType<typeof freshDb>>, input: Partial<RecordingInput>) => {
  const id = await saveRecording(db, null, { ...base, ...input }, false)
  await run(db, `UPDATE recording SET video_key = ?2, video_status = 'ready' WHERE id = ?1`, id, newVideoKey("mp3"))
  await saveRecording(db, id, { ...base, ...input }, true)
  return id
}

test("Duroos lessons are public, kept apart from class recordings and listed in order", async () => {
  const db = await freshDb()
  const series = await saveSeries(db, null, { title: "Marriage", description: "", cover_key: null })
  assert.equal((await listSeries(db)).length, 0, "a series with nothing published is not shown")
  const two = await withFile(db, { title: "Two", section: "duroos", series_id: series, episode: 2 })
  await withFile(db, { title: "One", section: "duroos", series_id: series, episode: 1 })
  await withFile(db, { title: "Alone", section: "duroos" })
  await saveRecording(db, null, { ...base, title: "Unfinished", section: "duroos", series_id: series }, false)
  assert.deepEqual((await lessonsInSeries(db, series)).map((r) => [r.title, r.visibility]), [["One", "public"], ["Two", "public"]])
  assert.deepEqual((await singleLessons(db)).map((r) => r.title), ["Alone"])
  assert.equal((await listSeries(db))[0].lessons, 2)
  assert.equal((await listRecordings(db)).length, 0, "Duroos is not in the class recordings")
  await deleteSeries(db, series)
  assert.equal((await singleLessons(db)).length, 3)
  assert.equal((await recordingBySlug(db, "two"))?.id, two)
  // Moving a lesson to the class side drops it from any series.
  await saveRecording(db, two, { ...base, title: "Two", section: "class", series_id: "x", episode: 4 }, false)
  assert.equal((await recordingBySlug(db, "two")), null)
})

test("audio files are recognised by their first bytes", () => {
  const bytes = (s: string) => Uint8Array.from(s.padEnd(16, "\0"), (c) => c.charCodeAt(0))
  assert.equal(videoKind(bytes("ID3\u0004")), "mp3")
  assert.equal(videoKind(bytes("\u00ff\u00fb\u0090")), "mp3")
  assert.equal(videoKind(bytes("\0\0\0 ftypM4A ")), "m4a")
  assert.equal(videoKind(bytes("\0\0\0 ftypisom"), true), "m4a")
  assert.equal(videoKind(bytes("\0\0\0 ftypisom")), "mp4")
  assert.equal(videoKind(bytes("%PDF-1.7")), null)
  assert.ok(isVideoKey(newVideoKey("m4a")) && isAudioKey(newVideoKey("mp3")) && !isAudioKey(newVideoKey("mp4")))
})
