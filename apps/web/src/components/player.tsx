"use client"
/* eslint-disable @next/next/no-img-element */
import type Hls from "hls.js"
import { useEffect, useRef, useState } from "react"

const RATES = [1, 1.25, 1.5, 2, 0.75]
const clock = (s: number) => {
  const t = Math.max(0, Math.floor(s)), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60)
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}` : `${m}:${String(t % 60).padStart(2, "0")}`
}
type Props = { src: string | null; poster: string | null; title: string; description: string; duration: number; chapters: { start_s: number; title: string }[]; why: string }

export function Player({ src, poster, title, description, duration, chapters, why }: Props) {
  const video = useRef<HTMLVideoElement>(null), box = useRef<HTMLDivElement>(null), ready = useRef<Promise<void> | null>(null), hls = useRef<Hls | null>(null)
  const [playing, setPlaying] = useState(false)
  const [started, setStarted] = useState(false)
  const [time, setTime] = useState(0)
  const [length, setLength] = useState(duration)
  const [rate, setRate] = useState(1)
  const [error, setError] = useState("")
  useEffect(() => () => hls.current?.destroy(), [])

  /** Nothing is loaded until someone presses play. */
  const load = () => (ready.current ??= (async () => {
    const v = video.current
    if (!v || !src) return
    if (v.canPlayType("application/vnd.apple.mpegurl")) { v.src = src; return }
    const { default: Lib } = await import("hls.js")
    if (!Lib.isSupported()) throw new Error("unsupported")
    const h = new Lib({ capLevelToPlayerSize: true })
    hls.current = h
    h.on(Lib.Events.ERROR, (_, data) => { if (data.fatal) setError("This video couldn’t be played. Please reload the page.") })
    await new Promise<void>((resolve) => { h.on(Lib.Events.MANIFEST_PARSED, () => resolve()); h.loadSource(src); h.attachMedia(v) })
  })())
  async function toggle() {
    if (!src) return setError(why)
    const v = video.current
    if (!v) return
    try {
      setStarted(true); await load()
      if (v.paused) await v.play()
      else v.pause()
    } catch (e) { if ((e as DOMException).name !== "AbortError") { ready.current = null; setError("This video couldn’t be played. Please reload the page.") } }
  }
  async function jump(to: number) {
    if (!src) return setError(why)
    const v = video.current
    if (!v) return
    setStarted(true)
    try { await load(); v.currentTime = to; setTime(to); await v.play() } catch { /* the browser may refuse to start by itself */ }
  }
  const current = chapters.findLast((c) => c.start_s <= time)
  return (
    <div className="cols cols-watch">
      <div className="col stretch">
        <div className="player on-dark" ref={box}>
          <video ref={video} playsInline preload="none" poster={poster ?? undefined} aria-label={title} onClick={toggle} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)} onDurationChange={(e) => { if (Number.isFinite(e.currentTarget.duration)) setLength(e.currentTarget.duration) }} />
          {started && src ? null : <button type="button" className="play-big" onClick={toggle} aria-label={`Play ${title}`}><span className="play"><img src="/art/play.svg" alt="" width={34} height={36} /></span></button>}
          <div className="player-bar">
            <button type="button" onClick={toggle} aria-label={playing ? "Pause" : "Play"}><svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">{playing ? <path d="M3 2h4v12H3zM9 2h4v12H9z" /> : <path d="M3 1.500v13l11-6.500z" />}</svg></button>
            <span>{clock(time)}</span>
            <input type="range" min={0} max={Math.max(1, Math.floor(length))} value={Math.floor(time)} aria-label="Position" aria-valuetext={`${clock(time)} of ${clock(length)}`} disabled={!src} onChange={(e) => jump(Number(e.target.value))} />
            <span>{clock(length)}</span>
            <button type="button" aria-label={`Speed, ${rate} times`} onClick={() => { const next = RATES[(RATES.indexOf(rate) + 1) % RATES.length]; setRate(next); if (video.current) video.current.playbackRate = next }}>{rate}x</button>
            <button type="button" aria-label="Full screen" onClick={() => { const v = video.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null; if (document.fullscreenElement) void document.exitFullscreen(); else if (box.current?.requestFullscreen) void box.current.requestFullscreen().catch(() => {}); else v?.webkitEnterFullscreen?.() }}><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.600" aria-hidden="true"><path d="M1.500 5.500v-4h4M14.500 5.500v-4h-4M1.500 10.500v4h4M14.500 10.500v4h-4" /></svg></button>
          </div>
        </div>
        {error ? <p className="note" role="status">{error}</p> : null}
        <h1 className="t42">{title}</h1>
        {description ? <p>{description}</p> : null}
      </div>
      {chapters.length ? <section className="panel chapters"><h2>Chapters</h2><ol className="plain">{chapters.map((c) => <li key={c.start_s}><button type="button" onClick={() => jump(c.start_s)} aria-current={started && current === c ? "true" : undefined}><span>{String(Math.floor(c.start_s / 60)).padStart(2, "0")}:{String(c.start_s % 60).padStart(2, "0")}</span>{c.title}</button></li>)}</ol></section> : null}
    </div>
  )
}
