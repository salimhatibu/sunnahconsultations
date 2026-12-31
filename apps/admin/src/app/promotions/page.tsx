import { listPromotions, type Promotion } from "@sc/db"
import { gbp, localDay } from "@sc/shared"
import { Field } from "@sc/ui"
import { ActionForm } from "@sc/ui/form"
import { Head } from "@/components/ui"
import { db, site } from "@/lib/server"
import { promotionAction } from "../actions"

export const metadata = { title: "Promotions" }
const pounds = (p: number | null | undefined) => (p ? (p / 100).toFixed(2) : "")
const off = (p: Promotion) => (p.type === "percentage" ? `${p.value}% off` : p.type === "fixed" ? `${gbp(p.value)} off` : "Free delivery")
function state(p: Promotion): string {
  const now = new Date().toISOString()
  if (!p.active) return "Paused"
  if (p.usage_limit !== null && p.used_count >= p.usage_limit) return "Used up"
  if (p.ends_at && p.ends_at < now) return "Ended"
  return p.starts_at && p.starts_at > now ? "Scheduled" : "Live"
}

function Fields({ p }: { p?: Promotion }) {
  const id = p?.id ?? "new"
  return (
    <ActionForm action={promotionAction} className="stack">
      <input type="hidden" name="id" value={p?.id ?? ""} />
      <div className="duo">
        <div className="field"><label htmlFor={`how-${id}`}>How people get it</label><select id={`how-${id}`} name="how" className="input" defaultValue={p?.automatic ? "automatic" : "code"}><option value="code">A code they type, or a link</option><option value="automatic">Applies to everyone, by itself</option></select></div>
        <Field id={`code-${id}`} name="code" label="Code" maxLength={40} placeholder="NIKAH10" defaultValue={p && !p.automatic ? p.code : ""} hint="Leave empty for an offer that applies by itself." />
        <div className="field"><label htmlFor={`type-${id}`}>Discount</label><select id={`type-${id}`} name="type" className="input" defaultValue={p?.type ?? "percentage"}><option value="percentage">Percentage off the books</option><option value="fixed">Amount off</option><option value="free_shipping">Free delivery</option></select></div>
        <Field id={`percent-${id}`} name="percent" label="Percent off" type="number" min={1} max={100} defaultValue={p?.type === "percentage" ? p.value : ""} hint="For a percentage discount." />
        <Field id={`amount-${id}`} name="amount" label="Amount off (GBP)" inputMode="decimal" defaultValue={p?.type === "fixed" ? pounds(p.value) : ""} hint="For an amount off." />
        <Field id={`minimum-${id}`} name="minimum" label="Minimum spend (GBP, optional)" inputMode="decimal" defaultValue={pounds(p?.min_subtotal)} />
        <Field id={`starts-${id}`} name="starts" label="Starts (optional)" type="date" defaultValue={p?.starts_at ? localDay(new Date(p.starts_at)) : ""} />
        <Field id={`ends-${id}`} name="ends" label="Ends (optional)" type="date" defaultValue={p?.ends_at ? localDay(new Date(p.ends_at)) : ""} />
        <Field id={`uses-${id}`} name="uses" label="Total uses allowed (optional)" type="number" min={1} defaultValue={p?.usage_limit ?? ""} />
        <Field id={`description-${id}`} name="description" label="Name or description" maxLength={120} defaultValue={p?.description} hint="An offer that applies by itself shows this at the top of the website." />
      </div>
      <label className="check"><input type="checkbox" name="active" defaultChecked={p ? Boolean(p.active) : true} />People can use this</label>
      <div className="row"><button className="btn small">{p ? "Save" : "Add promotion"}</button>{p ? <><button className="btn white small" name="do" value={p.active ? "pause" : "resume"}>{p.active ? "Pause" : "Resume"}</button><button className="link plain danger" name="do" value="delete" data-confirm="Delete this promotion?">Delete</button></> : null}</div>
    </ActionForm>
  )
}

export default async function Promotions() {
  const rows = await listPromotions(await db())
  return (
    <>
      <Head title="Promotions" sub="Discount codes to share, and offers that apply on their own. For books in the shop." />
      <div className="work">
        {rows.map((p) => (
          <details key={p.id} className="plainbox">
            <summary><strong>{p.automatic ? p.description : p.code}</strong>  •  {off(p)}  •  {state(p)}  •  used {p.used_count}{p.usage_limit !== null ? ` of ${p.usage_limit}` : ""}</summary>
            {p.automatic ? null : <p className="hint">Link to share: {site().url}/promo/{p.code}</p>}
            <Fields p={p} />
          </details>
        ))}
        <section className="plainbox"><h2>New promotion</h2><Fields key={`new${rows.length}`} /></section>
      </div>
    </>
  )
}
