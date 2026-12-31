import { bookingByToken } from "@sc/db"
import { buildCalendar } from "@sc/shared"
import { db, isToken, site } from "@/lib/server"

export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const b = isToken(token) ? await bookingByToken(await db(), token) : null
  if (!b) return new Response("Not found", { status: 404 })
  const url = `${site().url}/call/${token}`
  return new Response(buildCalendar("Sunnah Consultations", [{ uid: `${b.id}@sunnahconsultations`, title: "Counselling session", description: `Join your private call: ${url}`, url, start: b.starts_at, end: b.ends_at, alarmMinutesBefore: 60 }]), {
    headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": 'attachment; filename="counselling-session.ics"', "cache-control": "private, no-store" },
  })
}
