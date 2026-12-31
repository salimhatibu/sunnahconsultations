"use client"
import { Chat, Control, MediaControls, selfPeer, Stage, Tabs, useRoom } from "@sc/ui/live"
import { useState } from "react"
import { openCall } from "../../../actions"

export function CoachCall({ id, client }: { id: string; client: string }) {
  const room = useRoom()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  async function enter() {
    setBusy(true); setError("")
    try {
      const { token, error: problem } = await openCall(id)
      if (token) {
        const m = await room.join(token)
        await Promise.all([m.self.enableAudio(), m.self.enableVideo()]).catch(() => setError("Please allow this site to use your microphone and camera."))
      } else setError(problem ?? "The call couldn’t be opened.")
    } catch { setError("The call couldn’t be opened. Please check your connection and try again.") }
    setBusy(false)
  }
  const problem = error ? <p className="note bad" role="alert">{error}</p> : null
  if (!room.meeting) return <div className="plainbox"><p>{room.left ? "You’ve left the call." : `Join when you’re ready. ${client} can join from their own link.`}</p>{problem}<div><button type="button" className="btn" disabled={busy} onClick={enter}>{busy ? "Joining…" : room.left ? "Join again" : "Join the call"}</button></div></div>
  return <div className="live"><div><Stage room={room} speakers={room.peers} self={selfPeer(room.meeting)} empty="" banner={<span>{room.peers.length ? "Private call" : `Waiting for ${client}…`}</span>} controls={<><MediaControls room={room} share onError={setError} /><Control icon="leave" danger label="Leave" onClick={room.leave} /></>} />{problem}</div><Tabs tabs={[{ id: "chat", label: "Chat", body: <Chat lines={room.chat} send={(t) => room.meeting.chat.sendTextMessage(t)} /> }]} /></div>
}
