import { askQuestion } from "@sc/db"
import { cleanLines } from "@sc/shared"
import { db, isToken, readJson, throttled } from "@/lib/server"

export async function POST(request: Request) {
  const body = await readJson<{ ticket: string; body: string }>(request)
  const text = cleanLines(body?.body, 500)
  if (!isToken(body?.ticket)) return Response.json({ error: "This link isn’t valid." }, { status: 404 })
  if (!text) return Response.json({ error: "Please write your question." }, { status: 400 })
  if (await throttled("question", 300, 600, { value: body.ticket, limit: 10 })) return Response.json({ error: "Please wait a little before asking again." }, { status: 429 })
  return (await askQuestion(await db(), body.ticket, text)) ? Response.json({ ok: true }, { status: 201 }) : Response.json({ error: "Questions open while the class is live." }, { status: 404 })
}
