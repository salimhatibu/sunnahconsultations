import { listQuestions } from "@sc/db"
import { db } from "@/lib/server"
export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("class") ?? ""
  return Response.json(await listQuestions(await db(), id), { headers: { "cache-control": "private, no-store" } })
}
