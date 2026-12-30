import type { LiveClass } from "@sc/db"
import { canRegister } from "@sc/db"
import { gbp, whenText } from "@sc/shared"
import { Art } from "@sc/ui"
import Link from "next/link"

export const classWhen = (c: LiveClass) => (c.status === "live" ? "Live now" : c.starts_at ? whenText(c.starts_at) : "Dates to be announced")
export function ClassCard({ c }: { c: LiveClass }) {
  const open = canRegister(c)
  const full = c.seat_limit !== null && c.taken >= c.seat_limit
  return (
    <article className="card">
      <Link href={`/classes/${c.slug}`} className="poster" tabIndex={-1} aria-hidden="true"><Art src={c.poster_key} sizes="(max-width: 800px) 100vw, 620px" /></Link>
      <h3 className="t30"><Link href={`/classes/${c.slug}`}>{c.title}</Link></h3>
      <p className="meta">{c.summary}</p>
      {c.starts_at ? <p className="meta soft">{classWhen(c)}{c.price ? ` • ${gbp(c.price, true)}` : " • Free"}</p> : null}
      {open ? <Link href={`/classes/${c.slug}`} className="link">{full ? "Class full" : "Register"}</Link> : <Link href="/classes#updates" className="link" aria-label={`Get email updates about ${c.title}`}>Get email updates</Link>}
    </article>
  )
}
