import { ownedBook, saveProgress } from "@sc/db"
import { db, getCustomer } from "@/lib/server"

const whole = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max
export async function PUT(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const me = await getCustomer()
  if (!me) return Response.json({ error: "Please sign in." }, { status: 401 })
  const b = (await request.json().catch(() => null)) as { page?: unknown; percent?: unknown; bookmarks?: unknown } | null
  if (!b || !whole(b.page, 1, 5000) || !whole(b.percent, 0, 100) || !Array.isArray(b.bookmarks) || b.bookmarks.length > 200 || !b.bookmarks.every((n) => whole(n, 1, 5000))) return Response.json({ error: "Invalid place." }, { status: 400 })
  const d = await db()
  const book = await ownedBook(d, me.id, (await params).slug)
  if (!book) return Response.json({ error: "Not in your library." }, { status: 404 })
  await saveProgress(d, me.id, book.id, { page: b.page, percent: b.percent, bookmarks: b.bookmarks as number[] })
  return new Response(null, { status: 204 })
}
