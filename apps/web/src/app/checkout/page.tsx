import { ownedBook, quoteCart } from "@sc/db"
import { COUNTRIES, gbp } from "@sc/shared"
import { Cover } from "@sc/ui"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { Page } from "@/components/page"
import { bagId, db, getCustomer, payConfig } from "@/lib/server"
import { CheckoutForm } from "./form"

export const metadata: Metadata = { title: "Checkout" }
export default async function Checkout() {
  const d = await db()
  const q = await quoteCart(d, await bagId())
  if (!q.lines.length || q.lines.some((l) => !l.available)) redirect("/bag")
  const me = await getCustomer()
  const owned = me ? (await Promise.all(q.lines.filter((l) => l.format === "digital").map((l) => ownedBook(d, me.id, l.book.slug)))).find(Boolean) : null
  const covers = q.lines.map((l) => (
    <div key={l.book.id + l.format} className="line-item">
      <Cover book={l.book} width={q.lines.length === 1 ? 111.6 : 72} />
      <div><h3 className="t24">{l.book.title}</h3><p className="meta">{l.format === "digital" ? "PDF, read online" : `Printed copy × ${l.quantity}`}{l.book.pages ? `  •  ${l.book.pages} pages` : ""}</p><p className="price">{gbp(l.total)}</p></div>
    </div>
  ))
  return (
    <Page back={["/bag", "Back to your bag"]}>
      {owned ? <p className="note">You already own “{owned.title}” to read online. Please remove it from your bag.</p> : null}
      <CheckoutForm config={payConfig()} siteKey={process.env.TURNSTILE_SITE_KEY ?? ""} customer={me ? { name: me.name, email: me.email } : null} subtotal={q.subtotal} initialDiscount={q.discount} code={q.offer?.code.startsWith("AUTO-") ? q.offer.description : q.offer?.code ?? null} needsAddress={q.needsAddress} hasDigital={q.lines.some((l) => l.format === "digital")} items={covers} countries={COUNTRIES} />
    </Page>
  )
}
