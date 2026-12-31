import { listClassesAdmin } from "@sc/db"
import { redirect } from "next/navigation"
import { db } from "@/lib/server"
/** "Start live class" opens the studio for the class that is live or next. */
export async function GET() {
  const next = (await listClassesAdmin(await db(), "upcoming")).find((c) => c.status === "live" || c.status === "scheduled")
  redirect(next ? `/classes/${next.id}/studio` : "/classes/new")
}
