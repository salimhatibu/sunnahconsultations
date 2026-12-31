"use client"
import { Chat, Control, isSpeaker, MediaControls, selfPeer, Stage, Tabs, useRoom } from "@sc/ui/live"
import { useRouter } from "next/navigation"
import { useState, type FormEvent } from "react"

export function ClassRoom({ ticket, title }: { ticket: string; title: string }) {
  const router = useRouter()
  const room = useRoom()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [asked, setAsked] = useState("")
  const { meeting } = room

  async function enter() {
    setBusy(true); setError("")
    try {
      const res = await fetch("/api/live/join", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ticket }) })
      const data = (await res.json()) as { status?: string; authToken?: string; error?: string }
      if (data.error) setError(data.error)
      else if (data.authToken) await room.join(data.authToken)
      else router.refresh()
    } catch { setError("We couldn’t connect you. Please check your connection and try again.") }
    setBusy(false)
  }
  async function ask(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const res = await fetch("/api/live/questions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ticket, body: new FormData(form).get("question") }) }).catch(() => null)
    const data = (await res?.json().catch(() => null)) as { error?: string } | null
    if (res?.ok) form.reset()
    setAsked(res?.ok ? "Your question has been sent to the teacher." : (data?.error ?? "That didn’t send. Please try again."))
  }

  if (!meeting) {
    const over = room.left === "ended" || room.left === "kicked"
    return (
      <div className="message">
        <p>{over ? "The class has ended, or you’ve been removed from it." : room.left ? "You’ve left the class." : "The class is live. Join with your sound on. Your microphone and camera stay off."}</p>
        {error ? <p className="note bad" role="alert">{error}</p> : null}
        <button type="button" className="btn" disabled={busy} onClick={enter}>{busy ? "Joining…" : room.left ? "Join again" : "Join the class"}</button>
      </div>
    )
  }
  const stage: string = meeting.stage?.status ?? "OFF_STAGE"
  const speaking = stage === "ON_STAGE"
  const act = async (job: Promise<unknown>) => { try { await job } catch { setError("That didn’t work. Please try again.") } room.redraw() }
  const controls = speaking ? (
    <><MediaControls room={room} onError={setError} /><Control icon="hand" on label="Stop speaking" onClick={() => act(meeting.stage.leave())} /></>
  ) : stage === "ACCEPTED_TO_JOIN_STAGE" ? (
    <Control icon="mic" on label="You’re invited to speak. Turn on your microphone" onClick={() => act(meeting.stage.join().then(() => meeting.self.enableAudio()))} />
  ) : (
    <Control icon="hand" on={stage === "REQUESTED_TO_JOIN_STAGE"} label={stage === "REQUESTED_TO_JOIN_STAGE" ? "Lower hand" : "Raise hand"} onClick={() => act(stage === "REQUESTED_TO_JOIN_STAGE" ? meeting.stage.cancelRequestAccess() : meeting.stage.requestAccess())} />
  )
  return (
    <div className="live">
      <div>
        <Stage room={room} speakers={room.peers.filter(isSpeaker)} self={speaking ? selfPeer(meeting) : null} empty={`${title} is live. The teacher’s camera and screen are off.`} banner={<><span className="dot" aria-hidden="true" /><b>LIVE</b></>} controls={<>{controls}<Control icon="leave" label="Leave" onClick={room.leave} /></>} />
        {error ? <p className="note bad" role="alert">{error}</p> : null}
      </div>
      <Tabs tabs={[
        { id: "chat", label: "Chat", body: <Chat lines={room.chat} send={(t) => meeting.chat.sendTextMessage(t)} /> },
        { id: "ask", label: "Ask a question", body: <form onSubmit={ask} className="stack-form"><label className="label" htmlFor="question">Your question</label><textarea id="question" name="question" className="input" maxLength={500} required /><p className="hint">Only the teacher sees your question.</p>{asked ? <p className="note" role="status">{asked}</p> : null}<button className="btn">Send question</button></form> },
      ]} />
    </div>
  )
}
