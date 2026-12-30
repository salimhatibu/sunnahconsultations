import { all, chaptersOf, getRecording, streamFrom } from "@sc/db"
import { notFound } from "next/navigation"
import { db } from "@/lib/server"
import { RecordingForm } from "../form"
export const metadata = { title: "Edit recording" }
export default async function EditRecording({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const d = await db(), r = await getRecording(d, (await params).id)
  if (!r) notFound()
  const stream = streamFrom(process.env), code = process.env.STREAM_CUSTOMER_CODE
  const token = r.stream_uid && r.stream_status === "ready" && stream && code ? await stream.token(r.stream_uid, 4 * 3600).catch(() => null) : null
  return <RecordingForm r={r} chapters={await chaptersOf(d, r.id)} classes={await all(d, `SELECT id, title FROM live_class ORDER BY created_at DESC`)} saved={Boolean((await searchParams).saved)} player={token ? `https://customer-${code}.cloudflarestream.com/${token}/iframe` : null} />
}
