import { getEmail } from "@sc/db"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Head } from "@/components/ui"
import { db } from "@/lib/server"
export const metadata = { title: "Email" }
export default async function Email({ params }: { params: Promise<{ id: string }> }) {
  const e = await getEmail(await db(), (await params).id)
  if (!e) notFound()
  return <><Head title={e.subject} sub={`To ${e.recipient}`}><Link className="quiet" href="/emails">Email log</Link></Head><div className="work">{e.html ? <iframe className="preview" title="Email" sandbox="allow-popups allow-popups-to-escape-sandbox" srcDoc={e.html.replace("<head>", '<head><base target="_blank">')} /> : <p className="empty">The text is deleted once an email has been sent, because it can hold private links.</p>}</div></>
}
