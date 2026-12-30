import { getSettings, listAudit, listZones, luluFrom, realtimeFrom, streamFrom, type Zone } from "@sc/db"
import { clock, shortDate } from "@sc/shared"
import { Field } from "@sc/ui"
import { ActionForm } from "@sc/ui/form"
import Link from "next/link"
import { Head, Pill, Table } from "@/components/ui"
import { db, emailLive, stripe } from "@/lib/server"
import { settingsAction, zoneAction } from "../actions"
export const metadata = { title: "Settings" }
const pounds = (p: number | null | undefined) => (p == null ? "" : (p / 100).toFixed(2))
function ZoneForm({ z }: { z?: Zone }) {
  const id = z?.id ?? "new"
  return <ActionForm action={zoneAction} className="plainbox"><input type="hidden" name="id" value={z?.id ?? ""} /><div className="three"><Field id={`n-${id}`} name="name" label="Area" required defaultValue={z?.name} /><Field id={`f-${id}`} name="first" label="First copy (GBP)" inputMode="decimal" required defaultValue={pounds(z?.first_item)} /><Field id={`e-${id}`} name="extra" label="Each extra copy (GBP)" inputMode="decimal" defaultValue={pounds(z?.extra_item)} /></div><Field id={`c-${id}`} name="countries" label="Country codes" required placeholder="GB, IE" defaultValue={z?.countries} hint="Two-letter codes, or * for everywhere else." /><div className="between">{z ? <label className="check"><input type="checkbox" name="active" defaultChecked={Boolean(z.active)} />Deliver here</label> : <span />}<div className="row">{z ? <button className="link plain danger" name="do" value="delete" data-confirm="Delete this delivery area?">Delete</button> : null}<button className="btn small">{z ? "Save" : "Add area"}</button></div></div></ActionForm>
}
export default async function Settings() {
  const d = await db(), [s, zones, log] = await Promise.all([getSettings(d), listZones(d), listAudit(d)])
  const services: [string, boolean][] = [["Stripe payments", Boolean(stripe())], ["Live video (RealtimeKit)", Boolean(realtimeFrom(process.env))], ["Recordings (Cloudflare Stream)", Boolean(streamFrom(process.env) && process.env.STREAM_CUSTOMER_CODE)], ["Lulu printing", Boolean(luluFrom(process.env) && process.env.PRINT_LINK_SECRET)], ["Email to customers", emailLive() && Boolean(process.env.RESEND_API_KEY)]]
  return (
    <>
      <Head title="Settings" sub="Sessions, contact details, delivery and connections." />
      <div className="work">
        <ActionForm action={settingsAction} className="split form"><div className="stack"><h2>Private sessions</h2>
            <div className="duo"><Field id="individual" label="Individual price (GBP)" inputMode="decimal" defaultValue={pounds(s.priceIndividual)} hint="Leave empty to stop these bookings." /><Field id="couple" label="Couple price (GBP)" inputMode="decimal" defaultValue={pounds(s.priceCouple)} hint="Leave empty to stop these bookings." /><Field id="minutes" label="Session length (minutes)" type="number" min={15} max={240} defaultValue={s.sessionMinutes} /><Field id="buffer" label="Gap after each session (minutes)" type="number" min={0} max={240} defaultValue={s.bufferMinutes} /><Field id="notice" label="Least notice (hours)" type="number" min={0} max={720} defaultValue={s.noticeHours} /><Field id="horizon" label="Bookable days ahead" type="number" min={1} max={180} defaultValue={s.horizonDays} /></div>
            <div className="field"><label htmlFor="policy">Cancellation policy</label><textarea id="policy" name="policy" className="input" maxLength={2000} defaultValue={s.cancellationPolicy} /><span className="hint">Shown before people pay.</span></div><p><Link className="link" href="/availability">Weekly times and time off</Link></p></div>
          <div className="box"><h2>Contact</h2><Field id="contact" label="Public email" type="email" defaultValue={s.contactEmail} /><Field id="notify" label="Send new booking alerts to" type="email" defaultValue={s.adminNotifyEmail} /><Field id="instagram" label="Instagram link" type="url" defaultValue={s.instagram} /><Field id="telegram" label="Telegram link" type="url" defaultValue={s.telegram} /><button className="btn wide">Save settings</button></div></ActionForm>
        <h2>Delivery for printed books</h2>{zones.map((z) => <ZoneForm key={z.id} z={z} />)}<ZoneForm key={`new${zones.length}`} />
        <section className="plainbox"><h2>Connections</h2><dl className="facts">{services.map(([name, ok]) => <div key={name}><dt>{name}</dt><dd><Pill state={ok ? "paid" : "draft"} label={ok ? "Connected" : "Not set up"} /></dd></div>)}</dl></section>
        <section><div className="sec"><h2>Recent activity</h2></div><Table label="Activity" empty="Nothing yet." head={["When", "Who", "What", "Item"]} rows={log.map((l) => ({ key: l.id, cells: [`${shortDate(l.created_at)}, ${clock(l.created_at)}`, l.actor, l.action, l.target] }))} /></section>
      </div>
    </>
  )
}
