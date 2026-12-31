import { joinClass, realtimeFrom } from "@sc/db"
import { db, isToken, readJson, throttled } from "@/lib/server"

export async function POST(request: Request) {
  const body = await readJson<{ ticket: string }>(request)
  if (!isToken(body?.ticket)) return Response.json({ error: "This link isn’t valid." }, { status: 404 })
  if (await throttled("live-join", 600, 600, { value: body.ticket, limit: 20 })) return Response.json({ error: "Too many attempts. Please wait a few minutes." }, { status: 429 })
  try {
    const result = await joinClass(await db(), realtimeFrom(process.env), body.ticket)
    return result ? Response.json(result, { headers: { "cache-control": "no-store" } }) : Response.json({ error: "This link isn’t valid." }, { status: 404 })
  } catch (error) {
    console.error(JSON.stringify({ message: "class join failed", error: String(error) }))
    return Response.json({ error: "The class is busy. Please try again in a moment." }, { status: 503 })
  }
}
