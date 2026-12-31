import { isAudioKey, type Chapter, type getRecording, type Series } from "@sc/db"
import { duration } from "@sc/shared"
import { Field } from "@sc/ui"
import { ActionForm } from "@sc/ui/form"
import Link from "next/link"
import { Head } from "@/components/ui"
import { Upload } from "@/components/upload"
import { VideoUpload } from "@/components/video-upload"
import { recordingAction } from "../actions"

type Row = NonNullable<Awaited<ReturnType<typeof getRecording>>>
export function RecordingForm({ r, chapters = [], classes, series, saved }: { r?: Row; chapters?: Chapter[]; classes: { id: string; title: string }[]; series: Series[]; saved?: boolean }) {
  return (
    <>
      <Head title={r ? "Edit recording" : "Add recording"} sub="Upload video or audio, for a class or for Duroos."><Link href="/recordings" className="quiet">Cancel</Link><button form="recording" className="btn white" name="mode" value="draft" data-confirm={r?.status === "published" ? "Take this recording off the website?" : undefined}>{r?.status === "published" ? "Unpublish" : "Save draft"}</button></Head>
      <div className="work">{saved ? <p className="note good" role="status">Draft saved. You can now upload the video.</p> : null}
        <ActionForm id="recording" action={recordingAction} className="split form"><input type="hidden" name="id" value={r?.id ?? ""} />
          <div className="stack"><h2>Recording details</h2>
            <div className="field"><label htmlFor="section">Where it goes</label><select id="section" name="section" className="input" defaultValue={r?.section ?? "class"}><option value="class">sunnahconsultations: class recordings</option><option value="duroos">Duroos: free lessons and series</option></select></div>
            <Field id="title" label="Recording title" maxLength={120} required defaultValue={r?.title} />
            <div className="field"><label htmlFor="description">Description</label><textarea id="description" name="description" className="input" maxLength={4000} defaultValue={r?.description} /></div>
            {r ? <VideoUpload key={`${r.video_key}${r.video_status}`} id={r.id} state={r.video_status} length={r.duration_s} /> : <div className="drop"><strong>Video or audio</strong><span className="hint">MP4, WebM, MP3 or M4A  •  Up to 5 GB</span><button className="btn white small" name="mode" value="draft">Save, then choose a file</button></div>}
            {r?.video_key ? (isAudioKey(r.video_key)
              ? <audio src={`/api/video?id=${r.id}&v=${r.video_key.slice(7, 15)}`} controls preload="metadata" aria-label="Audio preview" style={{ width: "100%" }} />
              : <video src={`/api/video?id=${r.id}&v=${r.video_key.slice(7, 15)}`} controls preload="metadata" aria-label="Video preview" className="preview" style={{ height: "auto", maxHeight: 380 }} />) : null}
            <div className="stack duroos-only">
              <div className="field"><label htmlFor="series">Series</label><select id="series" name="series" className="input" defaultValue={r?.series_id ?? ""}><option value="">None, a single lesson</option>{series.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select></div>
              <Field id="new_series" label="Or start a new series" maxLength={120} placeholder="Name of the series" />
              <Field id="episode" label="Episode number" type="number" min={1} max={10000} defaultValue={r?.episode ?? ""} />
              <Field id="speaker" label="Speaker" maxLength={80} defaultValue={r?.speaker} />
            </div>
            <Field id="category" label="Category" maxLength={60} placeholder="Marriage guidance" defaultValue={r?.category} />
            <div className="field"><label htmlFor="chapters">Chapters</label><textarea id="chapters" name="chapters" className="input" rows={6} placeholder={"00:00 Introduction\n04:20 Recognising hurt"} defaultValue={chapters.map((c) => `${duration(c.start_s)} ${c.title}`).join("\n")} /><span className="hint">One on each line: the time, then the name.</span></div>
          </div>
          <div className="box"><h2>Cover image</h2>
            <Upload name="thumb" kind="image" title="Thumbnail" hint="JPG or PNG  •  16:9 landscape" action="Upload image" value={r?.thumb_key} />
            <div className="field class-only"><label htmlFor="visibility">Who can watch</label><select id="visibility" name="visibility" className="input" defaultValue={r?.visibility ?? "public"}><option value="public">Public</option><option value="unlisted">Unlisted: anyone with the link</option><option value="attendees">Registered attendees only</option></select></div>
            <div className="field class-only"><label htmlFor="class">From class</label><select id="class" name="class" className="input" defaultValue={r?.class_id ?? ""}><option value="">None</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select></div>
            <label className="check class-only"><input type="checkbox" name="library" defaultChecked={r ? Boolean(r.in_library) : true} />Show in the recording library</label>
            <button className="btn wide" name="mode" value="publish">{r?.status === "published" ? "Save changes" : "Publish recording"}</button>
            {r ? <button className="link plain danger" name="mode" value={r.archived_at ? "restore" : "archive"}>{r.archived_at ? "Move back to drafts" : "Archive this recording"}</button> : null}
          </div>
        </ActionForm>
      </div>
    </>
  )
}
