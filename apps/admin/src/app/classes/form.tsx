import type { LiveClass } from "@sc/db"
import { clock, localDay } from "@sc/shared"
import { Field } from "@sc/ui"
import { ActionForm } from "@sc/ui/form"
import Link from "next/link"
import { Head } from "@/components/ui"
import { Upload } from "@/components/upload"
import { classAction } from "../actions"

export function ClassForm({ c, saved, children }: { c?: LiveClass; saved?: boolean; children?: React.ReactNode }) {
  const dated = c?.status === "scheduled"
  return (
    <>
      <Head title={c ? "Edit class" : "Schedule class"} sub="Set a time and choose who can join."><Link href="/classes" className="quiet">Cancel</Link>{dated ? null : <button form="class" className="btn white" name="mode" value="draft">Save draft</button>}</Head>
      <div className="work">{saved ? <p className="note good" role="status">Saved.</p> : null}
        <ActionForm id="class" action={classAction} className="split form"><input type="hidden" name="id" value={c?.id ?? ""} />
          <div className="stack"><h2>Class details</h2>
            <Field id="title" label="Class title" maxLength={120} required defaultValue={c?.title} />
            <Field id="summary" label="Subtitle" maxLength={160} defaultValue={c?.summary} />
            <div className="field"><label htmlFor="description">Description</label><textarea id="description" name="description" className="input" maxLength={4000} defaultValue={c?.description} /></div>
            <div className="three"><Field id="day" label="Date" type="date" defaultValue={c?.starts_at ? localDay(new Date(c.starts_at)) : ""} /><Field id="time" label="Start time (UK)" type="time" defaultValue={c?.starts_at ? clock(c.starts_at) : ""} /><Field id="duration" label="Duration (minutes)" type="number" min={10} max={360} defaultValue={c?.duration_min ?? 60} /></div>
            <Upload name="poster" kind="image" title="Class poster" hint="JPG or PNG  •  16:9 landscape" action="Upload image" value={c?.poster_key} />
          </div>
          <div className="box"><h2>Registration</h2>
            <div className="field"><label htmlFor="access">Access</label><select id="access" name="access" className="input" defaultValue={c?.access ?? "open"}><option value="open">Open registration</option><option value="closed">Registration closed</option></select></div>
            <Field id="seats" label="Seat limit" type="number" min={1} max={5000} defaultValue={c ? (c.seat_limit ?? "") : 60} hint="Leave empty for no limit." />
            <Field id="price" label="Price per person (GBP)" inputMode="decimal" placeholder="Free" defaultValue={c?.price ? (c.price / 100).toFixed(2) : ""} />
            <label className="check"><input type="checkbox" name="announce" defaultChecked={c ? Boolean(c.email_on_publish) : true} />Email subscribers when published</label>
            <label className="check"><input type="checkbox" name="remind" defaultChecked={c ? Boolean(c.remind) : true} />Send a reminder 1 hour before class</label>
            <button className="btn wide" name="mode" value="schedule">{dated ? "Save changes" : "Schedule class"}</button>
            {dated ? <p className="hint">If you change the date or time, everyone registered is emailed.</p> : <button className="link plain" name="mode" value="announce">Show on the website without a date</button>}
          </div>
        </ActionForm>{children}
      </div>
    </>
  )
}
