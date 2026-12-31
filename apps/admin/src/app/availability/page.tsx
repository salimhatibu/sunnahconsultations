import { listBlocks, listRules } from "@sc/db"
import { Field } from "@sc/ui"
import { ActionForm } from "@sc/ui/form"
import Link from "next/link"
import { Head } from "@/components/ui"
import { db } from "@/lib/server"
import { availabilityAction, blockAction } from "../actions"

export const metadata = { title: "Availability" }
const DAYS = [[1, "Monday"], [2, "Tuesday"], [3, "Wednesday"], [4, "Thursday"], [5, "Friday"], [6, "Saturday"], [0, "Sunday"]] as const
const hm = (n: number) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`
const day = (d: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`))
export default async function Availability() {
  const d = await db(), [rules, blocks] = await Promise.all([listRules(d), listBlocks(d)])
  return (
    <>
      <Head title="Availability" sub="Choose when people can book a private session."><Link href="/bookings" className="quiet">All bookings</Link></Head>
      <div className="work split form">
        <ActionForm action={availabilityAction} className="stack"><h2>Weekly start times</h2><p>Write the times sessions can start, in UK time, with commas between them. Leave a day empty if you’re not available. Prices and session length are in <Link href="/settings">Settings</Link>.</p>
          <div className="slots">{DAYS.map(([n, name]) => <div key={n}><label className="label" htmlFor={`day${n}`}>{name}</label><input id={`day${n}`} name={`day${n}`} className="input" placeholder="Not available" defaultValue={rules.filter((r) => r.weekday === n).map((r) => hm(r.start_min)).join(", ")} /></div>)}</div>
          <div><button className="btn">Save weekly times</button></div></ActionForm>
        <div className="box"><h2>Time off</h2>
          {blocks.length ? <div className="stack">{blocks.map((b) => <ActionForm key={b.id} action={blockAction} className="between"><input type="hidden" name="id" value={b.id} /><span>{b.first_day === b.last_day ? day(b.first_day) : `${day(b.first_day)} to ${day(b.last_day)}`}{b.note ? `, ${b.note}` : ""}</span><button className="link plain danger" aria-label={`Remove time off from ${day(b.first_day)}`}>Remove</button></ActionForm>)}</div> : <p>No time off planned.</p>}
          <ActionForm action={blockAction} className="stack"><div className="duo"><Field id="first" label="First day" type="date" required /><Field id="last" label="Last day" type="date" /></div><Field id="note" label="Note (only you see this)" maxLength={200} /><button className="btn wide">Add time off</button></ActionForm>
        </div>
      </div>
    </>
  )
}
