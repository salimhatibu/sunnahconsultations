"use client"
import { useCallback, useEffect, useRef, useState } from "react"

/* eslint-disable @typescript-eslint/no-explicit-any -- the SDK's own types are far larger than what the rooms use */
export type Meeting = any
export type Peer = {
  id: string; userId: string; name: string; audioEnabled: boolean; audioTrack?: MediaStreamTrack; videoEnabled: boolean; videoTrack?: MediaStreamTrack
  screenShareEnabled: boolean; screenShareTracks?: { audio?: MediaStreamTrack; video?: MediaStreamTrack }; stageStatus?: string; presetName?: string
}
export type LeftState = "ended" | "kicked" | "left" | "rejected" | "disconnected" | "failed" | (string & {})
export type ChatLine = { id: string; userId: string; name: string; text: string; at: number }

// A speaker's sound counts as weak below 4 out of 10 and recovers at 6, so the warning doesn't flicker.
const WEAK = 4, RECOVERED = 6

/** Joins a room with a token and redraws whenever anything in it changes. */
export function useRoom() {
  const [meeting, setMeeting] = useState<Meeting | null>(null)
  const [left, setLeft] = useState<LeftState | null>(null)
  const [offline, setOffline] = useState(false)
  const [weak, setWeak] = useState<string[]>([])
  const [, setTick] = useState(0)
  const redraw = useCallback(() => setTick((t) => t + 1), [])
  const ref = useRef<Meeting | null>(null)

  const join = useCallback(async (authToken: string) => {
    const { default: Client } = await import("@cloudflare/realtimekit")
    const m: Meeting = await Client.init({ authToken, defaults: { audio: false, video: false } })
    setLeft(null); setOffline(false); setWeak([])
    const joined = m.participants.joined
    for (const e of ["participantJoined", "participantLeft", "audioUpdate", "videoUpdate", "screenShareUpdate", "stageStatusUpdate"]) joined.on(e, redraw)
    for (const e of ["audioUpdate", "videoUpdate", "screenShareUpdate"]) m.self.on(e, redraw)
    for (const e of ["stageStatusUpdate", "stageAccessRequestUpdate", "newStageRequest"]) m.stage?.on(e, redraw)
    m.chat?.on("chatUpdate", redraw)
    m.self.on("roomLeft", ({ state }: { state: LeftState }) => { ref.current = null; setMeeting(null); setLeft(state) })
    m.meta.on("socketConnectionUpdate", ({ state }: { state: string }) => setOffline(state === "reconnecting" || state === "disconnected"))
    joined.on("mediaScoreUpdate", (p: Peer, { kind, isScreenshare, score }: { kind: string; isScreenshare: boolean; score: number }) => {
      if (kind !== "audio" || isScreenshare) return
      setWeak((now) => (score < WEAK && !now.includes(p.name) ? [...now, p.name] : score >= RECOVERED && now.includes(p.name) ? now.filter((n) => n !== p.name) : now))
    })
    joined.on("participantLeft", (p: Peer) => setWeak((now) => now.filter((n) => n !== p.name)))
    await m.join()
    ref.current = m
    setMeeting(m)
    return m
  }, [redraw])
  const leave = useCallback(async () => {
    const m = ref.current
    ref.current = null
    await m?.leave().catch(() => {})
    setMeeting(null); setLeft("left")
  }, [])
  useEffect(() => () => { ref.current?.leave().catch(() => {}) }, [])

  const peers: Peer[] = meeting ? meeting.participants.joined.toArray() : []
  const chat: ChatLine[] = meeting?.chat ? meeting.chat.messages.filter((m: any) => m.type === "text").map((m: any) => ({ id: m.id, userId: m.userId, name: m.displayName, text: m.message, at: m.timeMs ?? new Date(m.time).getTime() })) : []
  return { meeting, join, leave, redraw, peers, chat, left, offline, weak }
}
export type Room = ReturnType<typeof useRoom>

export const sharerOf = (meeting: Meeting | null, peers: Peer[]): (Peer & { self: boolean }) | null =>
  !meeting ? null : meeting.self.screenShareEnabled ? { ...pick(meeting.self), self: true } : ((p) => (p ? { ...pick(p), self: false } : null))(peers.find((p) => p.screenShareEnabled))
const pick = (p: Peer): Peer => ({ id: p.id, userId: p.userId, name: p.name, audioEnabled: p.audioEnabled, audioTrack: p.audioTrack, videoEnabled: p.videoEnabled, videoTrack: p.videoTrack, screenShareEnabled: p.screenShareEnabled, screenShareTracks: p.screenShareTracks })
export const selfPeer = (meeting: Meeting): Peer => pick(meeting.self)
