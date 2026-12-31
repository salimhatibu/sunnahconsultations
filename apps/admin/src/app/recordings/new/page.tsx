import { all, listAllSeries } from "@sc/db"
import { db } from "@/lib/server"
import { RecordingForm } from "../form"
export const metadata = { title: "Add recording" }
export default async function NewRecording() {
  const d = await db()
  return <RecordingForm classes={await all(d, `SELECT id, title FROM live_class ORDER BY created_at DESC`)} series={await listAllSeries(d)} />
}
