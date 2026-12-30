import { audit, getRecording, run, streamFrom, videoOrigins } from "@sc/db"
import { db, fromHere, requireAdmin } from "@/lib/server"

/** Opens a resumable upload straight from the browser to Cloudflare Stream. The API token stays here. */
export async function POST(request: Request) {
  const who = await requireAdmin(), stream = streamFrom(process.env)
  if (!fromHere(request)) return Response.json({ error: "Not allowed." }, { status: 403 })
  if (!stream) return Response.json({ error: "Video uploads aren’t set up yet. Add the Cloudflare Stream token first." }, { status: 503 })
  const b = (await request.json().catch(() => null)) as { id?: string; size?: number; name?: string } | null
  const d = await db(), r = b?.id ? await getRecording(d, b.id) : null
  if (!r || !b?.size) return Response.json({ error: "Save the recording first." }, { status: 400 })
  if (b.size > 5 * 1024 ** 3) return Response.json({ error: "That file is too large. The limit is 5 GB." }, { status: 413 })
  try {
    const up = await stream.createUpload({ size: b.size, name: r.title, origins: videoOrigins(process.env) })
    await run(d, `UPDATE recording SET stream_uid = ?2, stream_status = 'uploading', status = 'draft' WHERE id = ?1`, r.id, up.uid)
    await audit(d, who, "uploaded a video", r.title)
    return Response.json({ uploadUrl: up.uploadUrl })
  } catch (error) {
    console.error(JSON.stringify({ message: "video upload refused", error: String(error) }))
    return Response.json({ error: "Cloudflare Stream refused the upload. Please check your Stream plan has minutes left." }, { status: 502 })
  }
}
