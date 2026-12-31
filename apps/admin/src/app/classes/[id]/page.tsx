import { getClass, listRegistrations } from "@sc/db"
import { gbp, shortDate, whenText } from "@sc/shared"
import { ActionForm } from "@sc/ui/form"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Head, Pill, Table } from "@/components/ui"
import { db } from "@/lib/server"
import { classCancelAction, removePersonAction } from "../../actions"
import { ClassForm } from "../form"

export const metadata = { title: "Class" }
export default async function ClassPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const d = await db(), c = await getClass(d, (await params).id)
  if (!c) notFound()
  const people = await listRegistrations(d, c.id), closed = ["live", "ended", "cancelled"].includes(c.status)
  const list = (
    <section><div className="sec"><h2>Registered ({people.length})</h2>{["scheduled", "live"].includes(c.status) ? <Link className="link" href={`/classes/${c.id}/studio`}>Open studio</Link> : null}</div>
      <Table label="People registered" empty="Nobody has registered yet." head={["Name", "Registered", "Paid", "Joined", "Actions"]} rows={people.map((p) => ({ key: p.id, cells: [<div key="n"><strong>{p.name}</strong><small>{p.email}</small></div>, shortDate(p.created_at), p.price ? gbp(p.price) : "Free", p.joined_at ? "Yes" : "No", closed && c.status !== "live" ? "" : <ActionForm key="r" action={removePersonAction} confirm={`Remove ${p.name}${p.price ? ` and refund ${gbp(p.price)}` : ""}?`}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="reg" value={p.id} /><button className="link plain danger" aria-label={`Remove ${p.name}`}>Remove</button></ActionForm>] }))} />
      {["announced", "scheduled"].includes(c.status) ? <ActionForm action={classCancelAction} confirm="Cancel this class? Everyone registered will be told, and anyone who paid will be refunded in full." style={{ marginTop: 20 }}><input type="hidden" name="id" value={c.id} /><button className="link plain danger">Cancel this class</button></ActionForm> : null}
    </section>
  )
  if (!closed) return <ClassForm c={c} saved={Boolean((await searchParams).saved)}>{list}</ClassForm>
  return <><Head title={c.title} sub={c.starts_at ? whenText(c.starts_at) : undefined}><Pill state={c.status} /></Head><div className="work">{list}</div></>
}
