"use client"
import type { Campaign } from "@sc/db"
import { Field } from "@sc/ui"
import { ActionForm } from "@sc/ui/form"
import Link from "next/link"
import { useState } from "react"
import { Editor } from "@/components/editor"
import { campaignAction, previewCampaign } from "../../actions"

const START = "<p>Assalamu alaykum,</p><p><br></p><p>Warm regards,<br>Sunnah Consultations</p>"
export function Compose({ c, active, live, saved, day, time }: { c?: Campaign; active: number; live: boolean; saved?: boolean; day?: string; time?: string }) {
  const [later, setLater] = useState(c?.status === "scheduled")
  const [preview, setPreview] = useState("")
  return (
    <>
      <div className="head"><div><h1>Compose email</h1><p>Write an update for your mailing list.</p></div><div className="row"><Link href="/subscribers" className="quiet">Cancel</Link><button form="email" className="btn white" name="mode" value="draft">Save draft</button></div></div>
      <div className="work">{saved ? <p className="note good" role="status">Draft saved.</p> : null}{live ? null : <p className="note">Email isn’t live yet. Anything you send is kept in the email log and doesn’t reach anyone.</p>}
        <ActionForm id="email" action={campaignAction} className="split form"><input type="hidden" name="id" value={c?.id ?? ""} />
          <div className="stack"><Field id="subject" label="Subject" maxLength={150} required defaultValue={c?.subject} /><Field id="preview" label="Preview text" maxLength={200} defaultValue={c?.preview} /><div className="field"><span className="label" id="body-label">Message</span><Editor name="body" labelledBy="body-label" value={c?.body_html ?? START} images /></div>
            {preview ? <iframe className="preview" title="Email preview" sandbox="" srcDoc={preview} /> : null}</div>
          <div className="box"><h2>Delivery</h2><Field id="to" label="Recipients" readOnly value={`All active subscribers (${active.toLocaleString("en-GB")})`} /><Field id="from" label="From" readOnly value="Sunnah Consultations" />
            <div className="field"><label htmlFor="timing">Send time</label><select id="timing" name="timing" className="input" defaultValue={later ? "later" : "now"} onChange={(e) => setLater(e.target.value === "later")}><option value="now">Send now</option><option value="later">Choose a time</option></select></div>
            {later ? <div className="duo"><Field id="day" label="Date" type="date" defaultValue={day} /><Field id="time" label="Time (UK)" type="time" defaultValue={time} /></div> : null}
            <p className="hint">Every email includes an unsubscribe link.</p>
            <div className="between"><button type="button" className="link plain" onClick={async (e) => { const f = new FormData(e.currentTarget.form as HTMLFormElement); setPreview(await previewCampaign(String(f.get("subject")), String(f.get("preview")), String(f.get("body")))) }}>Preview email</button><button className="link plain" name="mode" value="test">Send test email</button></div>
            <button className="btn wide" name="mode" value="send" data-confirm={`Send this to ${active} subscriber${active === 1 ? "" : "s"}${later ? " at the time you chose" : " now"}?`}>{later ? "Schedule email" : "Send email"}</button>
            {c?.status === "draft" ? <button className="link plain danger" name="mode" value="delete" data-confirm="Delete this draft?">Delete draft</button> : null}
          </div>
        </ActionForm>
      </div>
    </>
  )
}
