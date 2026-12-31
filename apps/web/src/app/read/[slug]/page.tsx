import { getProgress, ownedBook } from "@sc/db"
import type { Metadata } from "next"
import { mediaUrl } from "@sc/ui"
import { redirect } from "next/navigation"
import { Message } from "@/components/page"
import { Reader } from "@/components/reader"
import { db, getCustomer } from "@/lib/server"
import "../../reader.css"

export const metadata: Metadata = { title: "Reading", robots: { index: false } }
export default async function Read({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const me = await getCustomer()
  if (!me) redirect(`/account/sign-in?next=/read/${slug}`)
  const d = await db()
  const book = await ownedBook(d, me.id, slug)
  if (!book) return <Message title="This book isn’t in your library." text="If you’ve just paid, please wait a moment and try again." link={["/account", "Go to your books"]} />
  const p = await getProgress(d, me.id, book.id)
  return <Reader slug={slug} title={book.title} cover={mediaUrl(book.cover_key)} owner={me.email} start={p?.page ?? 1} bookmarks={p ? (JSON.parse(p.bookmarks) as number[]) : []} />
}
