import { getBook } from "@sc/db"
import { db, env } from "@/lib/server"
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const b = await getBook(await db(), (await params).id)
  const file = b?.pdf_key ? await (await env()).LIBRARY.get(b.pdf_key) : null
  if (!file) return new Response("Not found", { status: 404 })
  return new Response(file.body as unknown as BodyInit, { headers: { "content-type": "application/pdf", "content-disposition": "inline", "cache-control": "private, no-store" } })
}
