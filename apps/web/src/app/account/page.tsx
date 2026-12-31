import { libraryFor } from "@sc/db"
import { Cover } from "@sc/ui"
import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { Page } from "@/components/page"
import { db, getCustomer } from "@/lib/server"
import { resendVerify, signOutAction } from "./actions"

export const metadata: Metadata = { title: "Your books" }
export default async function Account({ searchParams }: { searchParams: Promise<{ sent?: string }> }) {
  const me = await getCustomer()
  if (!me) redirect("/account/sign-in")
  const books = await libraryFor(await db(), me.id)
  return (
    <Page>
      <div className="band-head"><h1>Your books</h1><nav className="row" aria-label="Account"><Link href="/account/orders" className="link plain">Your orders</Link><form action={signOutAction}><button className="link plain">Sign out</button></form></nav></div>
      {me.emailVerifiedAt ? null : <form action={resendVerify} className="note row"><span>{(await searchParams).sent ? "We’ve sent you a link. Please check your email." : `Please confirm your email address, ${me.email}.`}</span><button className="link plain">Send the link again</button></form>}
      {books.length ? <div className="grid3">{books.map((b) => (
        <article key={b.id} className="card">
          <Link href={`/read/${b.slug}`} className="shelf" style={{ background: b.panel_colour }} tabIndex={-1} aria-hidden="true"><Cover book={b} /></Link>
          <h2 className="t24"><Link href={`/read/${b.slug}`}>{b.title}</Link></h2>
          <p className="meta soft">{b.percent ? `${b.percent}% read` : "Not started"}</p>
          <Link href={`/read/${b.slug}`} className="link" aria-label={`Read ${b.title}`}>{b.page && b.page > 1 ? "Continue reading" : "Read book"}</Link>
        </article>
      ))}</div> : <div className="message"><p>Books you buy to read online will appear here.</p><Link href="/books" className="btn">Browse the bookshop</Link></div>}
    </Page>
  )
}
