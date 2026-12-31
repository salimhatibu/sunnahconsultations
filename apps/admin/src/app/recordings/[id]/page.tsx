import { all, listAllSeries, chaptersOf, getRecording } from "@sc/db"
import { notFound } from "next/navigation"
import { db } from "@/lib/server"
import { RecordingForm } from "../form"
export const metadata = { title: "Edit recording" }
export default async function EditRecording({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const d = await db(), r = await getRecording(d, (await params).id)
  if (!r) notFound()
  return <RecordingForm r={r} chapters={await chaptersOf(d, r.id)} classes={await all(d, `SELECT id, title FROM live_class ORDER BY created_at DESC`)} series={await listAllSeries(d)} saved={Boolean((await searchParams).saved)} />
}
