import { listBooksAdmin, tabCounts, type Tab } from "@sc/db"
import { gbp } from "@sc/shared"
import { Cover } from "@sc/ui"
import Link from "next/link"
import { Head, Pill, Tabs } from "@/components/ui"
import { months } from "@/lib/months"
import { db } from "@/lib/server"

export const metadata = { title: "Bookshop" }
export default async function Books({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams, open: Tab = tab === "draft" || tab === "archived" ? tab : "published"
  const d = await db(), [rows, n] = await Promise.all([listBooksAdmin(d, open, months()[0].from), tabCounts(d, "book")])
  return (
    <>
      <Head title="Bookshop" sub="Manage your books, prices and printed copies."><Link href="/books/new" className="btn">+  Add book</Link></Head>
      <div className="work"><Tabs base="/books" open={open} tabs={[["published", `Published (${n.published})`], ["draft", `Drafts (${n.draft})`], ["archived", `Archived (${n.archived})`]]} />
        {rows.length ? <div className="cards">{rows.map((b) => <article className="item" key={b.id}><div className="shelf" style={{ background: b.panel_colour }}><Cover book={b} width={180} /></div><div className="between"><Pill state={open} /><strong>{b.digital_enabled && b.digital_price ? gbp(b.digital_price) : b.print_price ? gbp(b.print_price) : ""}</strong></div><h2>{b.title}</h2><p>{[b.digital_enabled ? "PDF" : "", b.print_enabled ? (b.print_supply === "lulu" ? "Print (Lulu)" : `Print (${b.stock} in stock)`) : "", b.pages ? `${b.pages} pages` : "", `${b.sold} sold this month`, b.is_sample ? "Sample" : ""].filter(Boolean).join("  •  ")}</p><div className="between"><Link className="btn white" href={`/books/${b.id}`}>Edit book</Link>{b.pdf_key ? <a className="link" href={`/books/${b.id}/pdf`} target="_blank">View PDF</a> : null}</div></article>)}</div> : <p className="empty">Nothing here yet.</p>}
      </div>
    </>
  )
}
