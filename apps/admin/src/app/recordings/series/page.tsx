import { listAllSeries, type Series } from "@sc/db"
import { Field } from "@sc/ui"
import { ActionForm } from "@sc/ui/form"
import Link from "next/link"
import { Head } from "@/components/ui"
import { Upload } from "@/components/upload"
import { db } from "@/lib/server"
import { seriesAction } from "../../actions"

export const metadata = { title: "Duroos series" }
function SeriesForm({ s }: { s?: Series }) {
  const at = s?.id ?? "new"
  return (
    <ActionForm action={seriesAction} className="box">
      <h2>{s?.title ?? "New series"}</h2>
      <input type="hidden" name="id" value={s?.id ?? ""} />
      <Field id={`title-${at}`} name="title" label="Name" required maxLength={120} defaultValue={s?.title} />
      <div className="field"><label htmlFor={`description-${at}`}>Description</label><textarea id={`description-${at}`} name="description" className="input" maxLength={2000} defaultValue={s?.description} /></div>
      <Upload name="cover" kind="image" title="Cover image" hint="JPG or PNG  •  3:4 portrait" action="Upload image" value={s?.cover_key} />
      <button className="btn" name="mode" value="save">{s ? "Save changes" : "Add series"}</button>
      {s ? <button className="link plain danger" name="mode" value="delete" data-confirm="Delete this series? Its lessons are kept as single lessons.">Delete series</button> : null}
    </ActionForm>
  )
}
export default async function SeriesAdmin() {
  const series = await listAllSeries(await db())
  return (
    <>
      <Head title="Duroos series" sub="Group free lessons into a series."><Link href="/recordings" className="quiet">Back to recordings</Link></Head>
      <div className="work"><div className="cards"><SeriesForm />{series.map((s) => <SeriesForm key={s.id} s={s} />)}</div></div>
    </>
  )
}
