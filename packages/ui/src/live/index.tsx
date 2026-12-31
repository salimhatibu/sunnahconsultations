"use client"
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react"
import { sharerOf, type ChatLine, type Peer, type Room } from "./use-room"

export * from "./use-room"

const PATHS: Record<string, ReactNode> = {
  mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3" /></>,
  camera: <><rect x="3" y="6" width="12.500" height="12" rx="2.500" /><path d="m15.500 10.500 5.500-3v9l-5.500-3" /></>,
  share: <><rect x="3" y="4.500" width="18" height="12" rx="2" /><path d="M12 13.500V8m-2.500 2.200L12 7.700l2.500 2.500M8.500 20h7" /></>,
  record: <><circle cx="12" cy="12" r="8.500" /><circle cx="12" cy="12" r="3.200" fill="currentColor" /></>,
  hand: <path d="M7 12V6.500a1.500 1.500 0 0 1 3 0V11m0-5.500a1.500 1.500 0 0 1 3 0V11m0-4.500a1.500 1.500 0 0 1 3 0V13m0-3a1.500 1.500 0 0 1 3 0v4.500A6.500 6.500 0 0 1 12.500 21c-3 0-4.300-1.500-5.700-4L4.700 13.300a1.500 1.500 0 0 1 2.500-1.600L8.500 13.500" />,
  leave: <path d="M14 4.500H6.500v15H14M10.500 12H21m-3.500-3.500L21 12l-3.500 3.500" />,
  full: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />,
  shrink: <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />,
}
export function Icon({ name, off }: { name: string; off?: boolean }) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.700" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{PATHS[name]}{off ? <path d="M4 4l16 16" /> : null}</svg>
}
export function Control({ icon, label, onClick, on, off, danger, disabled }: { icon: string; label: string; onClick: () => void; on?: boolean; off?: boolean; danger?: boolean; disabled?: boolean }) {
  return <button type="button" className={`ctl${on ? " on" : ""}${danger ? " danger" : ""}`} onClick={onClick} disabled={disabled}><Icon name={icon} off={off} /><span>{label}</span></button>
}

function useTrack<T extends HTMLMediaElement>(track?: MediaStreamTrack) {
  const ref = useRef<T>(null)
  useEffect(() => {
    if (!ref.current) return
    ref.current.srcObject = track ? new MediaStream([track]) : null
    if (track) ref.current.play().catch(() => {})
  }, [track])
  return ref
}
export function Sound({ track }: { track?: MediaStreamTrack }) {
  return <audio ref={useTrack<HTMLAudioElement>(track)} autoPlay />
}
function Picture({ track, label, mirror, fit }: { track?: MediaStreamTrack; label: string; mirror?: boolean; fit?: boolean }) {
  return <video ref={useTrack<HTMLVideoElement>(track)} autoPlay playsInline muted aria-label={label} className={`${mirror ? "mirror" : ""}${fit ? " fit" : ""}`} />
}
export function Tile({ peer, self, big }: { peer: Peer; self?: boolean; big?: boolean }) {
  return (
    <div className={`tile${big ? " big" : ""}`}>
      {peer.videoEnabled && peer.videoTrack ? <Picture track={peer.videoTrack} label={self ? "Your camera" : `${peer.name}’s camera`} mirror={self} /> : <span className="initial" aria-hidden="true">{peer.name.trim().slice(0, 1).toUpperCase()}</span>}
      <span className="who">{self ? "You" : peer.name}{peer.audioEnabled ? "" : " (muted)"}</span>
    </div>
  )
}

/**
 * Full screen. The picture covers everything, and the controls appear only while the pointer is near
 * the bottom, or after a tap or a key press. Where a browser can't do real full screen on a panel
 * (iPhones), the panel covers the page instead.
 */
function useFullScreen() {
  const box = useRef<HTMLDivElement>(null), dock = useRef<HTMLDivElement>(null)
  const [big, setBig] = useState(false)
  const [shown, setShown] = useState(true)
  useEffect(() => {
    const left = () => { if (!document.fullscreenElement) setBig(false) }
    document.addEventListener("fullscreenchange", left)
    return () => document.removeEventListener("fullscreenchange", left)
  }, [])
  useEffect(() => {
    const el = box.current
    if (!big || !el) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const hideIn = (ms: number) => { clearTimeout(timer); timer = setTimeout(() => setShown(false), ms) }
    const peek = () => { setShown(true); hideIn(3000) }
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return
      if (e.clientY >= (dock.current?.getBoundingClientRect().top ?? window.innerHeight) - 40) { clearTimeout(timer); timer = undefined; setShown(true) }
      else hideIn(600)
    }
    const press = (e: PointerEvent) => { if (e.pointerType !== "mouse") peek() }
    const out = () => hideIn(600)
    const key = (e: KeyboardEvent) => (e.key === "Escape" ? setBig(false) : peek())
    el.addEventListener("pointermove", move); el.addEventListener("pointerdown", press); el.addEventListener("pointerleave", out)
    window.addEventListener("keydown", key)
    const scroll = document.body.style.overflow
    document.body.style.overflow = "hidden"
    peek()
    return () => {
      clearTimeout(timer)
      el.removeEventListener("pointermove", move); el.removeEventListener("pointerdown", press); el.removeEventListener("pointerleave", out)
      window.removeEventListener("keydown", key)
      document.body.style.overflow = scroll
    }
  }, [big])
  function toggle() {
    if (big) {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
      return setBig(false)
    }
    setBig(true)
    box.current?.requestFullscreen?.().catch(() => {})
  }
  return { box, dock, big, idle: big && !shown, toggle }
}

/** The dark panel from the design: a shared screen or cameras, with the controls along the bottom. */
export function Stage({ room, speakers, self, banner, controls, empty }: { room: Room; speakers: Peer[]; self: Peer | null; banner?: ReactNode; controls: ReactNode; empty: string }) {
  const { box, dock, big, idle, toggle } = useFullScreen()
  const sharer = sharerOf(room.meeting, room.peers)
  const people = [...(self ? [{ peer: self, self: true }] : []), ...speakers.map((peer) => ({ peer, self: false }))]
  const notices = [...(room.offline ? ["Your connection dropped. Reconnecting…"] : []), ...room.weak.map((n) => `${n}’s connection is weak, so their sound may break up.`)]
  return (
    <div className={`live-stage on-dark${big ? " is-big" : ""}${idle ? " is-idle" : ""}`} ref={box}>
      {room.peers.map((p) => <Sound key={p.id} track={p.audioEnabled ? p.audioTrack : undefined} />)}
      {sharer && !sharer.self ? <Sound track={sharer.screenShareTracks?.audio} /> : null}
      <div className="live-bar">{banner}{big ? null : <button type="button" className="live-full" aria-label="Full screen" onClick={toggle}><Icon name="full" /></button>}</div>
      <div className="live-view">
        {sharer ? <Picture track={sharer.screenShareTracks?.video} label={sharer.self ? "Your shared screen" : `${sharer.name}’s shared screen`} fit /> : people.length ? <div className="tiles" data-n={Math.min(people.length, 4)}>{people.map((x) => <Tile key={x.peer.id} {...x} big />)}</div> : <p>{empty}</p>}
      </div>
      <div className="live-notices" role="status">{notices.map((n) => <p key={n}>{n}</p>)}</div>
      <div className="live-dock" ref={dock}>
        {sharer && people.length ? <div className="live-strip">{people.map((x) => <Tile key={x.peer.id} {...x} />)}</div> : null}
        <div className="live-controls">{controls}{big ? <button type="button" className="ctl" onClick={toggle}><Icon name="shrink" /><span>Exit full screen</span></button> : null}</div>
      </div>
    </div>
  )
}

export function MediaControls({ room, share, onError }: { room: Room; share?: boolean; onError: (text: string) => void }) {
  const me = room.meeting.self
  const flip = async (on: boolean, start: () => Promise<void>, stop: () => Promise<void>, problem: string) => {
    onError("")
    try { await (on ? stop() : start()) } catch (e) { if ((e as DOMException)?.name !== "AbortError") onError(problem) }
    room.redraw()
  }
  return (
    <>
      <Control icon="mic" off={!me.audioEnabled} label={me.audioEnabled ? "Mute" : "Unmute"} onClick={() => flip(me.audioEnabled, () => me.enableAudio(), () => me.disableAudio(), "Please allow this site to use your microphone.")} />
      <Control icon="camera" off={!me.videoEnabled} label={me.videoEnabled ? "Camera off" : "Camera on"} onClick={() => flip(me.videoEnabled, () => me.enableVideo(), () => me.disableVideo(), "Please allow this site to use your camera.")} />
      {share ? <Control icon="share" on={me.screenShareEnabled} label={me.screenShareEnabled ? "Stop sharing" : "Share screen"} onClick={() => flip(me.screenShareEnabled, () => me.enableScreenShare(), () => me.disableScreenShare(), "Your screen couldn’t be shared. Please use a computer with Chrome, Edge or Firefox.")} /> : null}
    </>
  )
}

const at = (ms: number) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" }).format(ms)
export function Chat({ lines, send }: { lines: ChatLine[]; send: (text: string) => Promise<void> }) {
  const list = useRef<HTMLUListElement>(null)
  const [error, setError] = useState("")
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight }) }, [lines.length])
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget, text = String(new FormData(form).get("text")).trim()
    if (!text) return
    try { await send(text); form.reset(); setError("") } catch { setError("That message wasn’t sent. Please try again.") }
  }
  return (
    <div className="chat">
      <ul ref={list} className="chat-lines" aria-live="polite" tabIndex={0} aria-label="Messages">{lines.length ? lines.map((l) => <li key={l.id}><p><strong>{l.name}</strong> <time>{at(l.at)}</time></p><p>{l.text}</p></li>) : <li className="hint">No messages yet.</li>}</ul>
      {error ? <p className="note bad" role="alert">{error}</p> : null}
      <form onSubmit={submit} className="say"><label className="sr" htmlFor="say">Message everyone</label><input id="say" name="text" className="input" placeholder="Message everyone" maxLength={500} autoComplete="off" /><button className="link plain">Send</button></form>
    </div>
  )
}
export function Tabs({ tabs }: { tabs: { id: string; label: string; body: ReactNode }[] }) {
  const [open, setOpen] = useState(tabs[0].id)
  return (
    <section className="live-side">
      <div className="live-tabs" role="tablist" onKeyDown={(e) => {
        const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0
        if (!step) return
        const next = tabs[(tabs.findIndex((t) => t.id === open) + step + tabs.length) % tabs.length].id
        setOpen(next); document.getElementById(`tab-${next}`)?.focus()
      }}>{tabs.map((t) => <button key={t.id} type="button" role="tab" id={`tab-${t.id}`} aria-controls={`panel-${t.id}`} aria-selected={open === t.id} tabIndex={open === t.id ? 0 : -1} onClick={() => setOpen(t.id)}>{t.label}</button>)}</div>
      {tabs.map((t) => <div key={t.id} role="tabpanel" id={`panel-${t.id}`} aria-labelledby={`tab-${t.id}`} hidden={open !== t.id}>{t.body}</div>)}
    </section>
  )
}
/** The host is known by their room role, never by their name. */
export const isSpeaker = (p: Peer) => p.stageStatus === "ON_STAGE" || p.audioEnabled || p.videoEnabled || p.screenShareEnabled
