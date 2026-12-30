"use client"
import { Chat, Control, MediaControls, selfPeer, Stage, Tabs, useRoom } from "@sc/ui/live"
import { useState } from "react"

export function CallRoom({ ticket }: { ticket: string }) {
  const room = useRoom()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  async function enter() {
    setBusy(true); setError("")
    try {
      const res = await fetch("/api/call/join", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ticket }) })
      const data = (await res.json()) as { authToken?: string; error?: string }
      if (data.authToken) {
        const m = await room.join(data.authToken)
        await Promise.all([m.self.enableAudio(), m.self.enableVideo()]).catch(() => setError("Please allow this site to use your microphone and camera, then turn them on below."))
      } else setError(data.error ?? "We couldn’t connect your call. Please try again.")
    } catch { setError("We couldn’t connect your call. Please check your connection and try again.") }
    setBusy(false)
  }
  const problem = error ? <p className="note bad" role="alert">{error}</p> : null
  if (!room.meeting) return (
    <div className="message"><p>{room.left ? "You’ve left the call." : "Your room is open. Your browser will ask to use your microphone and camera. The call isn’t recorded."}</p>{problem}<button type="button" className="btn" disabled={busy} onClick={enter}>{busy ? "Joining…" : room.left ? "Join again" : "Join the call"}</button></div>
  )
  return (
    <div className="live">
      <div>
        <Stage room={room} speakers={room.peers} self={selfPeer(room.meeting)} empty="" banner={<span>{room.peers.length ? "Private call" : "Waiting for the other person to join…"}</span>} controls={<><MediaControls room={room} onError={setError} /><Control icon="leave" danger label="Leave" onClick={room.leave} /></>} />
        {problem}
      </div>
      <Tabs tabs={[{ id: "chat", label: "Chat", body: <Chat lines={room.chat} send={(t) => room.meeting.chat.sendTextMessage(t)} /> }]} />
    </div>
  )
}
