import { bookBySlug, ownedBook, priceOf } from "@sc/db"
import { sanitizeHtml } from "@sc/shared"
import { Cover } from "@sc/ui"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { BuyBox } from "@/components/buy-box"
import { Reviews } from "@/components/reviews"
import { Page } from "@/components/page"
import { db, getCustomer } from "@/lib/server"

type Props = { params: Promise<{ slug: string }> }
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const b = await bookBySlug(await db(), (await params).slug)
  return b ? { title: b.title, description: b.summary } : {}
}
export default async function BookPage({ params }: Props) {
  const d = await db()
  const b = await bookBySlug(d, (await params).slug)
  if (!b) notFound()
  const me = await getCustomer()
  const owned = me ? Boolean(await ownedBook(d, me.id, b.slug)) : false
  return (
    <Page back={["/books", "Back to the bookshop"]}>
      <div className="cols cols-book">
        <div className="shelf tall" style={{ background: b.panel_colour }}><Cover book={b} width={284.4} /></div>
        <div className="col">
          <h1>{b.title}</h1>
          <p className="meta soft">{b.pages ? `${b.pages} pages` : null}</p>
          {b.summary ? <p>{b.summary}</p> : null}
          {owned ? <p className="note good">You own this book. <Link href={`/read/${b.slug}`}>Read it now</Link></p> : null}
          <BuyBox bookId={b.id} slug={b.slug} digital={owned ? null : priceOf(b, "digital")} print={priceOf(b, "print")} soldOut={Boolean(b.print_enabled) && b.print_supply === "stock" && b.stock < 1} />
          {b.description ? <div className="prose" dangerouslySetInnerHTML={{ __html: sanitizeHtml(b.description) }} /> : null}
        </div>
      </div>
      <Reviews bookId={b.id} slug={b.slug} me={me} />
    </Page>
  )
}
