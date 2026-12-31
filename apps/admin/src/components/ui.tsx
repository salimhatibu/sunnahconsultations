import Link from "next/link"
import type { ReactNode } from "react"

export function Head({ title, sub, children }: { title: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return <div className="head"><div><h1>{title}</h1>{sub ? <p>{sub}</p> : null}</div>{children ? <div className="row">{children}</div> : null}</div>
}
export function Stats({ items }: { items: { label: string; value: ReactNode; note?: string }[] }) {
  return <dl className="stats on-dark">{items.map((i) => <div key={i.label}><dt>{i.label}</dt><dd>{i.value}{i.note ? <small>{i.note}</small> : null}</dd></div>)}</dl>
}
export function Table({ head, rows, empty, label }: { head: string[]; rows: { key: string; cells: ReactNode[] }[]; empty: string; label: string }) {
  if (!rows.length) return <p className="empty">{empty}</p>
  return (
    <div className="table" tabIndex={0} role="region" aria-label={label}>
      <table><thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{rows.map((r) => <tr key={r.key}>{r.cells.map((c, i) => <td key={i} data-label={head[i]}>{c}</td>)}</tr>)}</tbody></table>
    </div>
  )
}
export function Tabs({ base, tabs, open }: { base: string; tabs: [string, string][]; open: string }) {
  return <nav className="tabs" aria-label="Show">{tabs.map(([k, label], i) => <Link key={k} href={i ? `${base}?tab=${k}` : base} aria-current={k === open ? "page" : undefined}>{label}</Link>)}</nav>
}
const TONE: Record<string, string> = { confirmed: "ok", completed: "off", pending: "", declined: "bad", cancelled: "bad", paid: "ok", refunded: "", partially_refunded: "", active: "ok", unsubscribed: "off", published: "ok", draft: "off", scheduled: "ok", announced: "", live: "bad", ended: "off", sent: "ok", sending: "", failed: "bad", logged: "off", queued: "" }
const NAME: Record<string, string> = { partially_refunded: "Part refunded", active: "Subscribed", logged: "Not sent (test mode)" }
export const Pill = ({ state, label }: { state: string; label?: string }) => <span className={`pill ${TONE[state] ?? ""}`}>{label ?? NAME[state] ?? state.charAt(0).toUpperCase() + state.slice(1)}</span>
export const Go = ({ href, children, about }: { href: string; children: ReactNode; about?: string }) => <Link href={href} className="link" aria-label={about ? `${String(children)}: ${about}` : undefined}>{children}</Link>
