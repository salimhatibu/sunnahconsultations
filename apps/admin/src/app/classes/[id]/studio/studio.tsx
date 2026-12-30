"use client"
/* eslint-disable @next/next/no-img-element */
import type { Question } from "@sc/db"
import { Chat, Control, isSpeaker, MediaControls, selfPeer, Stage, Tabs, useRoom, type Peer } from "@sc/ui/live"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { answerQuestion, enterStudio, studioAction } from "../../../actions"

const two = (n: number) => String(n).padStart(2, "0")
type Props = { id: string; title: string; when: string; registered: number; startedAt: string | null; recording: boolean; invite: string; poster: string | null; questions: Question[] }
export function Studio(p: Props) {
  const router = useRouter(), room = useRoom(), { meeting } = room
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [note, setNote] = useState("")
  const [recording, setRecording] = useState(p.recording)
  const [questions, setQuestions] = useState(p.questions)
  const [started, setStarted] = useState(p.startedAt)
  const [now, setNow] = useState<number | null>(null)
  const live = Boolean(meeting)
  useEffect(() => { if (!live) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [live])
  useEffect(() => {
    if (!live) return
    const look = async () => { try { const r = await fetch(`/api/questions?class=${p.id}`); if (r.ok) setQuestions(await r.json()) } catch { /* tried again shortly */ } }
    const t = setInterval(look, 8000)
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => { clearInterval(t); window.removeEventListener("beforeunload", warn) }
  }, [live, p.id])

  async function enter() {
    if (!started && !window.confirm("Start the class now? Everyone registered will be able to join.")) return
    setBusy(true); setError("")
    try {
      const { token, error: problem } = await enterStudio(p.id)
      if (!token) setError(problem ?? "The class couldn’t be started.")
      else {
        setStarted((s) => s ?? new Date().toISOString())
        const m = await room.join(token)
        // Hosts usually start on stage. If the preset puts them off it, step on.
        if (m.stage && m.stage.status !== "ON_STAGE") await m.stage.join().catch(() => {})
        await m.self.enableAudio().catch(() => setError("Please allow this site to use your microphone, then press Unmute."))
        room.redraw()
      }
    } catch { setError("We couldn’t connect you. Please check your connection and try again.") }
    setBusy(false)
  }
  async function run(what: "end" | "record" | "stop") {
    if (what === "end" && !window.confirm("End the class for everyone?")) return
    setBusy(true); setError(""); setNote("")
    const r = await studioAction(p.id, what).catch(() => ({ error: "That didn’t work. Please try again.", message: undefined }))
    setBusy(false)
    if (r.error) return setError(r.error)
    if (what === "end") { await room.leave(); router.push("/classes?tab=past"); return }
    setRecording(what === "record"); setNote(r.message ?? "")
  }
  const stage = async (job: Promise<unknown>) => { try { await job } catch { setError("That didn’t work. Please try again.") } room.redraw() }
  const secs = started && now ? Math.max(0, Math.floor((now - new Date(started).getTime()) / 1000)) : 0
  const waiting = questions.filter((q) => !q.answered_at).length
  const requests: { displayName: string; userId: string }[] = meeting?.stage?.getAccessRequests?.()?.stageRequests ?? []
  const count = room.peers.length + 1
  return (
    <>
      <div className="head"><div><h1>Live studio</h1><p>{live ? <>Live now  •  <span suppressHydrationWarning>{two(Math.floor(secs / 3600))}:{two(Math.floor((secs % 3600) / 60))}:{two(secs % 60)}</span>  •  {count} participant{count === 1 ? "" : "s"}</> : started ? "This class is live." : p.when}</p></div>
        <div className="row">{started ? <button type="button" className="btn white" disabled={busy} onClick={() => run("end")}>End class</button> : null}<button type="button" className="btn" onClick={() => navigator.clipboard.writeText(p.invite).then(() => setNote("Invite link copied."), () => setError(`Please copy this link: ${p.invite}`))}>Copy invite link</button></div></div>
      <div className="work">
        {error ? <p className="note bad" role="alert">{error}</p> : null}{note ? <p className="note good" role="status">{note}</p> : null}
        {!meeting ? <div className="live"><div className="live-stage on-dark" style={{ gridTemplateRows: "auto minmax(0, 1fr) auto" }}><div className="live-bar">{room.left ? "You’ve left the studio. The class is still running." : started ? "This class is already live." : "Not live yet"}</div><div className="live-view">{p.poster ? <img src={p.poster} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <p>{p.title}</p>}</div><div className="live-controls"><button type="button" className="ctl on" disabled={busy} onClick={enter}>{busy ? "Connecting…" : started ? "Return to the class" : "Start class"}</button></div></div>
          <div className="box"><h2>Before you start</h2><p>{p.registered} registered.</p><p>Use a computer with Chrome or Edge to share your screen. Your camera stays off until you turn it on.</p><p>Press Record during the class if you want a video. Nothing is recorded otherwise.</p></div></div> : (
          <div className="live"><Stage room={room} self={meeting.self.videoEnabled ? selfPeer(meeting) : null} speakers={room.peers.filter(isSpeaker)} empty="You’re live. Turn on your camera or share your screen." banner={<><span className="dot" aria-hidden="true" /><b>LIVE</b><span>{meeting.self.screenShareEnabled ? "You’re sharing your screen" : recording ? "Recording" : ""}</span></>}
            controls={<><MediaControls room={room} share onError={setError} /><Control icon="record" on={recording} disabled={busy} label={recording ? "Stop recording" : "Record"} onClick={() => run(recording ? "stop" : "record")} /></>} />
            <Tabs tabs={[
              { id: "chat", label: "Chat", body: <Chat lines={room.chat} send={(t) => meeting.chat.sendTextMessage(t)} /> },
              { id: "people", label: `People (${count})${requests.length ? ` • ${requests.length} hand${requests.length === 1 ? "" : "s"} up` : ""}`, body: <ul className="people">{requests.map((r) => <li key={r.userId}><strong>{r.displayName} has a hand up</strong><button type="button" className="link plain" onClick={() => stage(meeting.stage.grantAccess([r.userId]))}>Let them speak</button><button type="button" className="link plain" onClick={() => stage(meeting.stage.denyAccess([r.userId]))}>Not now</button></li>)}<li><span>You (host)</span></li>{room.peers.map((x: Peer) => <li key={x.id}><span>{x.name}</span>{x.stageStatus === "ON_STAGE" ? <button type="button" className="link plain" onClick={() => stage(meeting.stage.kick([x.userId]))}>Stop them speaking</button> : null}</li>)}</ul> },
              { id: "qa", label: `Q&A (${waiting})`, body: questions.length ? <ul className="people">{questions.map((q) => <li key={q.id} className={q.answered_at ? "done" : ""}><span><strong>{q.name}</strong><br />{q.body}</span><button type="button" className="link plain" onClick={() => { const done = !q.answered_at; setQuestions((all) => all.map((x) => (x.id === q.id ? { ...x, answered_at: done ? new Date().toISOString() : null } : x))); void answerQuestion(p.id, q.id, done).catch(() => setError("That question couldn’t be updated.")) }}>{q.answered_at ? "Reopen" : "Mark answered"}</button></li>)}</ul> : <p className="hint">Questions from the class will appear here.</p> },
            ]} /></div>)}
        <h2>{p.title}</h2>
      </div>
    </>
  )
}
