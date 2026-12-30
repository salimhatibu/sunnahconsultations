import { listBooks } from "@sc/db"
import type { Metadata } from "next"
import { BookCard } from "@/components/book-card"
import { Page } from "@/components/page"
import { db } from "@/lib/server"

export const metadata: Metadata = { title: "Bookshop", description: "Books on marriage to read online or order as a printed copy." }
export default async function Books() {
  const books = await listBooks(await db())
  return (
    <Page back={["/", "Back to home"]}>
      <div className="intro"><h1>The PDF bookshop</h1><p>Read online as soon as you’ve paid. Some books can also be sent to you as a printed copy.</p></div>
      {books.length ? <div className="grid3">{books.map((b) => <BookCard key={b.id} b={b} />)}</div> : <p>Our first books are on their way.</p>}
    </Page>
  )
}
