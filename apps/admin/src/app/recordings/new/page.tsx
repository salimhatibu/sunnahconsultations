import { all } from "@sc/db"
import { db } from "@/lib/server"
import { RecordingForm } from "../form"
export const metadata = { title: "Add recording" }
export default async function NewRecording() { return <RecordingForm classes={await all(await db(), `SELECT id, title FROM live_class ORDER BY created_at DESC`)} /> }
