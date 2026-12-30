import { checkPrintLink, one } from "@sc/db"
import { db, env } from "@/lib/server"

/** Lets Lulu fetch one print file through a signed link that expires. */
export async function GET(request: Request, { params }: { params: Promise<{ book: string; part: string }> }) {
  const { book, part } = await params
  const q = new URL(request.url).searchParams
  const secret = process.env.PRINT_LINK_SECRET
  if (!secret || !(await checkPrintLink(secret, book, part, Number(q.get("until")), q.get("sig") ?? ""))) return Response.json({ error: "This link isn’t valid." }, { status: 403 })
  const row = await one<{ key: string | null }>(await db(), `SELECT ${part === "cover" ? "lulu_cover_key" : "lulu_interior_key"} AS key FROM book WHERE id = ?1`, book)
  const file = row?.key ? await (await env()).LIBRARY.get(row.key) : null
  if (!file) return Response.json({ error: "Not found." }, { status: 404 })
  return new Response(file.body as unknown as BodyInit, { headers: { "content-type": "application/pdf", "content-length": String(file.size), "cache-control": "private, no-store", "x-robots-tag": "noindex" } })
}
