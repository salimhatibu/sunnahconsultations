import { listAllFaqs, type FaqRow } from "@sc/db"
import { Field } from "@sc/ui"
import { ActionForm } from "@sc/ui/form"
import { Head } from "@/components/ui"
import { db } from "@/lib/server"
import { faqAction } from "../actions"
export const metadata = { title: "Questions and answers" }
function Faq({ q }: { q?: FaqRow }) {
  const id = q?.id ?? "new"
  return <ActionForm action={faqAction} className="plainbox"><input type="hidden" name="id" value={q?.id ?? ""} /><Field id={`q-${id}`} name="question" label="Question" maxLength={200} required defaultValue={q?.question} /><div className="field"><label htmlFor={`a-${id}`}>Answer</label><textarea id={`a-${id}`} name="answer" className="input" maxLength={2000} required defaultValue={q?.answer} /></div><div className="between"><div className="row"><label className="label" htmlFor={`s-${id}`}>Position</label><input id={`s-${id}`} name="sort" type="number" min={0} max={999} className="input" style={{ width: 90 }} defaultValue={q?.sort ?? 99} />{q ? <label className="check"><input type="checkbox" name="active" defaultChecked={Boolean(q.active)} />Show on the website</label> : null}</div><div className="row">{q ? <button className="link plain danger" name="do" value="delete" data-confirm="Delete this question?">Delete</button> : null}<button className="btn small">{q ? "Save" : "Add question"}</button></div></div></ActionForm>
}
export default async function Faqs() {
  const rows = await listAllFaqs(await db())
  return <><Head title="Questions and answers" sub="Shown on the home page." /><div className="work">{rows.map((q) => <Faq key={q.id} q={q} />)}<h2>Add a question</h2><Faq key={`new${rows.length}`} /></div></>
}
