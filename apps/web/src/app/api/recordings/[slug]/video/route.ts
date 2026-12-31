import { fromPlayer, isAudioKey, mayWatch, recordingBySlug, videoResponse, type Bucket } from "@sc/db"
import { db, env, getCustomer, isToken } from "@/lib/server"

const deny = (status: number, error: string) => Response.json({ error }, { status, headers: { "cache-control": "no-store" } })

/** The video behind a published recording. An account is needed, and who may watch is worked out on every request. */
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const d = await db(), r = await recordingBySlug(d, (await params).slug)
  // Duroos audio is free, so it may be downloaded. Everything else plays on its own page only.
  const download = new URL(request.url).searchParams.has("download") && r?.section === "duroos" && r.visibility === "public" && isAudioKey(r.video_key)
  if (!download && !fromPlayer(request)) return deny(403, "Please watch this on the recording’s own page.")
  const me = await getCustomer()
  if (!me) return deny(401, "Please sign in to listen.")
  if (!r?.video_key || r.video_status !== "ready") return deny(404, "Not found.")
  const ticket = new URL(request.url).searchParams.get("ticket") ?? undefined
  if (!(await mayWatch(d, r, { ticket: isToken(ticket) ? ticket : undefined, email: me.emailVerifiedAt ? me.email : null }))) return deny(403, "This recording is for people who registered for the class.")
  const res = await videoResponse(request, (await env()).LIBRARY as unknown as Bucket, r.video_key)
  if (download) res.headers.set("content-disposition", `attachment; filename="${r.slug}${r.video_key.slice(r.video_key.lastIndexOf("."))}"`)
  return res
}
