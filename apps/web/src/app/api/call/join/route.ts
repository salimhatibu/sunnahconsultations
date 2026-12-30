import { bookingByToken, callOpen, joinCall, realtimeFrom } from "@sc/db"
import { db, isToken, readJson, throttled } from "@/lib/server"

export async function POST(request: Request) {
  const body = await readJson<{ ticket: string }>(request)
  const d = await db()
  const b = isToken(body?.ticket) ? await bookingByToken(d, body.ticket) : null
  if (!b) return Response.json({ error: "This link isn’t valid." }, { status: 404 })
  if (await throttled("call-join", 60, 600, { value: b.id, limit: 30 })) return Response.json({ error: "Too many attempts. Please wait a few minutes." }, { status: 429 })
  if (!callOpen(b)) return Response.json({ error: "Your room opens 10 minutes before your session." }, { status: 409 })
  const rt = realtimeFrom(process.env)
  try {
    if (!rt) throw new Error("RealtimeKit is not set up")
    return Response.json({ status: "live", authToken: await joinCall(d, rt, b, "client", b.name) }, { headers: { "cache-control": "no-store" } })
  } catch (error) {
    console.error(JSON.stringify({ message: "call join failed", booking: b.id, error: String(error) }))
    return Response.json({ error: "We couldn’t connect your call. Please try again in a moment." }, { status: 503 })
  }
}
