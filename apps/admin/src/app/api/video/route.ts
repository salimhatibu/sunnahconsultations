import { audit, fromPlayer, getRecording, isVideoKey, newVideoKey, setVideo, VIDEO_LIMIT, videoKind, videoResponse, type Bucket } from "@sc/db"
import { db, env, fromHere, requireAdmin } from "@/lib/server"

const bad = (error: string, status = 400) => Response.json({ error }, { status })
const PART = 10 * 1024 * 1024
const WRONG = "This isn’t an MP4, WebM, MP3 or M4A file. If it is a video from an iPhone or a Mac, export it as MP4 first."
async function target(request: Request) {
  await requireAdmin()
  const q = new URL(request.url).searchParams, key = q.get("key") ?? "", upload = q.get("upload") ?? ""
  return fromHere(request) && isVideoKey(key) && upload ? { id: q.get("id") ?? "", part: Number(q.get("part")), up: (await env()).LIBRARY.resumeMultipartUpload(key, upload), key } : null
}

/** The preview on the edit page. */
export async function GET(request: Request) {
  await requireAdmin()
  if (!fromPlayer(request)) return bad("Not allowed.", 403)
  const r = await getRecording(await db(), new URL(request.url).searchParams.get("id") ?? "")
  return r?.video_key ? videoResponse(request, (await env()).LIBRARY as unknown as Bucket, r.video_key) : bad("Not found.", 404)
}
/** Starts an upload. The video then arrives in parts, because one request can't carry a whole class. */
export async function POST(request: Request) {
  await requireAdmin()
  const b = fromHere(request) ? ((await request.json().catch(() => null)) as { id?: string; size?: number; start?: number[]; audio?: boolean } | null) : null
  if (!b?.size || !b.id || !(await getRecording(await db(), b.id))) return bad("Save the recording first.")
  if (b.size > VIDEO_LIMIT) return bad("That file is too large. The limit is 5 GB.", 413)
  const kind = Array.isArray(b.start) ? videoKind(Uint8Array.from(b.start.slice(0, 16)), b.audio === true) : null
  if (!kind) return bad(WRONG)
  const key = newVideoKey(kind)
  return Response.json({ key, uploadId: (await (await env()).LIBRARY.createMultipartUpload(key)).uploadId })
}
export async function PUT(request: Request) {
  const t = await target(request)
  if (!t || !Number.isInteger(t.part) || t.part < 1 || t.part > Math.ceil(VIDEO_LIMIT / PART)) return bad("That upload isn’t valid.")
  const body = await request.arrayBuffer()
  if (!body.byteLength || body.byteLength > PART) return bad("That part isn’t valid.", 413)
  return Response.json({ etag: (await t.up.uploadPart(t.part, body)).etag })
}
export async function PATCH(request: Request) {
  const t = await target(request), who = await requireAdmin()
  const b = (await request.json().catch(() => null)) as { parts?: { partNumber: number; etag: string }[]; seconds?: number } | null
  if (!t || !b?.parts?.length) return bad("That upload isn’t valid.")
  const store = (await env()).LIBRARY, d = await db(), done = await t.up.complete(b.parts)
  const start = await store.get(t.key, { range: { offset: 0, length: 16 } })
  if (done.size > VIDEO_LIMIT || !start || !videoKind(new Uint8Array(await start.arrayBuffer()))) { await store.delete(t.key); return bad(WRONG) }
  const seconds = Number.isFinite(b.seconds) && Number(b.seconds) > 0 ? Math.round(Number(b.seconds)) : null
  if (!(await setVideo(d, store as unknown as Bucket, t.id, t.key, seconds))) { await store.delete(t.key); return bad("Save the recording first.") }
  await audit(d, who, "uploaded a recording", (await getRecording(d, t.id))?.title)
  return Response.json({ ok: true })
}
/** Throws away an upload that was stopped. */
export async function DELETE(request: Request) {
  const t = await target(request)
  if (!t) return bad("That upload isn’t valid.")
  await t.up.abort().catch(() => {})
  return Response.json({ ok: true })
}
