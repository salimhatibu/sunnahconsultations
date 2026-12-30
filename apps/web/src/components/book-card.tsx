import { priceOf, type Book } from "@sc/db"
import { gbp } from "@sc/shared"
import { Cover } from "@sc/ui"
import Link from "next/link"

export function BookCard({ b }: { b: Book }) {
  const digital = priceOf(b, "digital"), print = priceOf(b, "print")
  const from = digital ?? print
  return (
    <article className="card">
      <Link href={`/books/${b.slug}`} className="shelf" style={{ background: b.panel_colour }} tabIndex={-1} aria-hidden="true"><Cover book={b} /></Link>
      <div className="price-row"><h3 className="t24"><Link href={`/books/${b.slug}`}>{b.title}</Link></h3>{from !== null ? <span className="price">{gbp(from, true)}</span> : null}</div>
      <p className="meta soft">{[digital !== null ? "PDF" : null, print !== null ? "Printed" : null].filter(Boolean).join(" or ") || "Not available yet"}{b.pages ? `  •  ${b.pages} pages` : ""}</p>
      <Link href={`/books/${b.slug}`} className="link" aria-label={`${digital !== null ? "Buy PDF" : "See book"}: ${b.title}`}>{digital !== null ? "Buy PDF" : "See book"}</Link>
    </article>
  )
}
