import { quoteCart } from "@sc/db"
import { gbp } from "@sc/shared"
import { Cover } from "@sc/ui"
import type { Metadata } from "next"
import Link from "next/link"
import { Page } from "@/components/page"
import { bagId, db } from "@/lib/server"
import { changeBag } from "./actions"

export const metadata: Metadata = { title: "Your bag" }
export default async function Bag() {
  const q = await quoteCart(await db(), await bagId())
  if (!q.lines.length) return <Page back={["/books", "Back to the bookshop"]} narrow><h1>Your bag is empty</h1><p>Books you add will appear here.</p><p><Link href="/books" className="btn">Browse the bookshop</Link></p></Page>
  const ready = q.lines.every((l) => l.available)
  return (
    <Page back={["/books", "Continue browsing"]}>
      <h1>Your bag</h1>
      <div className="cols cols-side">
        <ul className="plain bag">
          {q.lines.map((l) => (
            <li key={l.book.id + l.format}>
              <Cover book={l.book} width={90} />
              <div className="bag-main">
                <h2 className="t24"><Link href={`/books/${l.book.slug}`}>{l.book.title}</Link></h2>
                <p className="meta soft">{l.format === "digital" ? "Read online" : "Printed copy"}</p>
                {l.available ? null : <p className="note bad">Not available in that quantity. Please change or remove it.</p>}
                <form action={changeBag} className="row">
                  <input type="hidden" name="book" value={l.book.id} /><input type="hidden" name="format" value={l.format} />
                  {l.format === "print" ? <div className="qty" role="group" aria-label={`Quantity of ${l.book.title}`}>
                    <button name="quantity" value={l.quantity - 1} aria-label="One fewer">−</button><span>{l.quantity}</span><button name="quantity" value={Math.min(20, l.quantity + 1)} aria-label="One more">+</button>
                  </div> : null}
                  <button className="link plain" name="quantity" value="0" aria-label={`Remove ${l.book.title}`}>Remove</button>
                </form>
              </div>
              <strong className="price">{gbp(l.total)}</strong>
            </li>
          ))}
        </ul>
        <section className="panel">
          <h2>Summary</h2>
          <dl className="sum"><div><dt>Subtotal</dt><dd>{gbp(q.subtotal)}</dd></div>{q.needsAddress ? <div><dt>Delivery</dt><dd>Worked out at checkout</dd></div> : null}</dl>
          {ready ? <Link href="/checkout" className="btn wide">{"Checkout   →"}</Link> : <button className="btn wide" disabled>Update your bag to continue</button>}
        </section>
      </div>
    </Page>
  )
}
