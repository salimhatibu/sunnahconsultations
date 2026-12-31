import { priceOf, type Book, type Rating } from "@sc/db"
import { gbp } from "@sc/shared"
import { Cover } from "@sc/ui"
import Link from "next/link"
import { Stars } from "./stars"

export function BookCard({ b, rating }: { b: Book; rating?: Rating }) {
  const digital = priceOf(b, "digital"), print = priceOf(b, "print")
  const from = digital ?? print
  const label = digital === null ? "See book" : digital === 0 ? "Read free" : "Buy PDF"
  return (
    <article className="card">
      <Link href={`/books/${b.slug}`} className="shelf" style={{ background: b.panel_colour }} tabIndex={-1} aria-hidden="true"><Cover book={b} /></Link>
      <div className="price-row"><h3 className="t24"><Link href={`/books/${b.slug}`}>{b.title}</Link></h3>{from !== null ? <span className="price">{from === 0 ? "Free" : gbp(from, true)}</span> : null}</div>
      {rating ? <p className="meta"><Stars value={rating.average} count={rating.count} /></p> : null}
      <p className="meta soft">{[digital !== null ? "PDF" : null, print !== null ? "Printed" : null].filter(Boolean).join(" or ") || "Not available yet"}{b.pages ? `  •  ${b.pages} pages` : ""}</p>
      <Link href={`/books/${b.slug}`} className="link" aria-label={`${label}: ${b.title}`}>{label}</Link>
    </article>
  )
}
