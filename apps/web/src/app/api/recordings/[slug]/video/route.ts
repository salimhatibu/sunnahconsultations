import { fromPlayer, mayWatch, recordingBySlug, videoResponse, type Bucket } from "@sc/db"
import { db, env, getCustomer, isToken } from "@/lib/server"

const deny = (status: number, error: string) => Response.json({ error }, { status, headers: { "cache-control": "no-store" } })

/** The video behind a published recording. Who may watch is worked out on every request. */
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  if (!fromPlayer(request)) return deny(403, "Please watch this on the recording’s own page.")
  const d = await db(), r = await recordingBySlug(d, (await params).slug)
  if (!r?.video_key || r.video_status !== "ready") return deny(404, "Not found.")
  const ticket = new URL(request.url).searchParams.get("ticket") ?? undefined
  const me = r.visibility === "attendees" ? await getCustomer() : null
  if (!(await mayWatch(d, r, { ticket: isToken(ticket) ? ticket : undefined, email: me?.emailVerifiedAt ? me.email : null }))) return deny(403, "This recording is for people who registered for the class.")
  return videoResponse(request, (await env()).LIBRARY as unknown as Bucket, r.video_key)
}
