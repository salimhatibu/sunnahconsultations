"use client"
import Link from "next/link"
import { useCallback, useEffect, useRef, useState } from "react"
import { clock, readNumber, store } from "./listening-store"

/**
 * Arruhayn's listening room, in light colours: a stage that plays one recording, with large round
 * controls. Playback resumes where the listener stopped, kept in this browser only.
 */
type Neighbour = { href: string; label: string }
type Props = {
  id: string; src: string; title: string; description: string; duration: number; speaker?: string; series?: string; episode?: number | null; date?: string
  previous?: Neighbour; next?: Neighbour; download?: string; autoStart?: boolean
}
const SPEEDS = [1, 1.25, 1.5, 2, 0.75]

export function ListeningRoom({ id, src, title, description, duration, speaker, series, episode, date, previous, next, download, autoStart }: Props) {
  const audio = useRef<HTMLAudioElement>(null), previousLink = useRef<HTMLAnchorElement>(null), nextLink = useRef<HTMLAnchorElement>(null)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [length, setLength] = useState(duration)
  const [speed, setSpeed] = useState(1)
  const [note, setNote] = useState("")
  const [shared, setShared] = useState(false)
  const name = episode != null ? `Episode ${episode} · ${title}` : title

  const play = useCallback(() => audio.current?.play().then(() => setNote("")).catch((e: DOMException) => { if (e.name !== "AbortError") setNote(e.name === "NotAllowedError" ? "Press play to start listening." : "This recording couldn’t be played. Please reload the page.") }), [])
  const toggle = useCallback(() => { if (audio.current?.paused) void play(); else audio.current?.pause() }, [play])
  const seek = useCallback((to: number) => { const a = audio.current; if (!a) return; a.currentTime = Math.max(0, Math.min(a.duration || Infinity, to)); setTime(a.currentTime) }, [])
  const skip = useCallback((by: number) => seek((audio.current?.currentTime ?? 0) + by), [seek])

  // The stored speed and place are only known in the browser, so they are read after the page is up.
  const restore = useCallback(() => {
    const a = audio.current
    if (!a) return
    const length = Number.isFinite(a.duration) ? a.duration : duration
    setLength(length)
    if (length) store(`duration:${id}`, length)
    const rate = readNumber("player:speed")
    a.playbackRate = SPEEDS.includes(rate) ? rate : 1
    setSpeed(a.playbackRate)
    const at = readNumber(`pos:${id}`)
    if (at > 0 && at < length) seek(at)
  }, [duration, id, seek])
  // The details can arrive before this page is interactive, and then no event follows.
  useEffect(() => { if (audio.current?.readyState) queueMicrotask(restore) }, [restore])
  useEffect(() => { if (autoStart) void play() }, [autoStart, play])

  // Lock screen and headphone buttons.
  useEffect(() => {
    if (!("mediaSession" in navigator) || typeof MediaMetadata === "undefined") return
    const session = navigator.mediaSession
    session.metadata = new MediaMetadata({ title: name, artist: speaker || "Sunnah Consultations", album: series || "Sunnah Consultations", artwork: [{ src: "/art/monogram.png" }] })
    const actions: [MediaSessionAction, MediaSessionActionHandler | null][] = [
      ["play", () => void play()], ["pause", () => audio.current?.pause()], ["seekbackward", () => skip(-15)], ["seekforward", () => skip(30)],
      ["previoustrack", previous ? () => previousLink.current?.click() : null], ["nexttrack", next ? () => nextLink.current?.click() : null],
    ]
    const set = (a: MediaSessionAction, h: MediaSessionActionHandler | null) => { try { session.setActionHandler(a, h) } catch { /* this browser has no such button */ } }
    actions.forEach(([a, h]) => set(a, h))
    return () => { actions.forEach(([a]) => set(a, null)); session.metadata = null }
  }, [name, speaker, series, previous, next, play, skip])

  // Space plays and pauses; the arrow keys skip. Left alone while typing or on a button.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (el.closest("input, textarea, select") || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === " " && !el.closest("button, a")) { e.preventDefault(); toggle() }
      if (e.key === "ArrowLeft") skip(-15)
      if (e.key === "ArrowRight") skip(30)
    }
    window.addEventListener("keydown", key)
    return () => window.removeEventListener("keydown", key)
  }, [toggle, skip])

  const nextSpeed = () => {
    const to = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]
    setSpeed(to); store("player:speed", to)
    if (audio.current) audio.current.playbackRate = to
  }
  async function share() {
    try {
      if (navigator.share) await navigator.share({ title: name, url: location.href })
      else { await navigator.clipboard.writeText(location.href); setShared(true) }
    } catch { /* closed without sharing */ }
  }
  const done = length ? Math.min(1, time / length) : 0

  return (
    <div className="room">
      <section className="stage" aria-label="The listening room">
        <div className="stage-head"><span>The listening room</span><span className="stage-status" aria-live="polite">{playing ? <i aria-hidden="true" /> : null}{playing ? "Playing" : time > 0 ? "Paused" : "Ready"}</span></div>
        {/* The word lengthens as the lesson plays, and is at full stretch when it ends. */}
        <p className="stage-word" lang="ar" dir="rtl" aria-hidden="true" style={{ ["--k" as string]: 0.15 + 0.85 * done }}>
          {/* The joiners keep the letters in their joined forms on either side of the stroke. */}
          <span>{"السن\u200d"}</span><span className="stage-joint"><svg viewBox="0 -103 1000 119" preserveAspectRatio="none"><path d="M0 -103C260 -103 300 -43 500 -43S740 -103 1000 -103V16C740 16 700 56 500 56S260 16 0 16Z" /></svg></span><span>{"\u200dة"}</span>
        </p>
        <p className="stage-caption">{speaker ? `A lesson by ${speaker}` : title}</p>
        <div className="stage-controls">
          <div><button type="button" className="round" aria-label="Back 15 seconds" onClick={() => skip(-15)}>↺</button><span>−15s</span></div>
          <div><button type="button" className="round main" aria-label={playing ? "Pause" : "Play"} onClick={toggle}><i aria-hidden="true" className={playing ? "glyph-pause" : "glyph-play"} /></button><span>{playing ? "Pause" : "Play"}</span></div>
          <div><button type="button" className="round" aria-label="Forward 30 seconds" onClick={() => skip(30)}>↻</button><span>+30s</span></div>
          <div><button type="button" className="round" aria-label={`Speed, ${speed} times`} onClick={nextSpeed}><b aria-hidden="true">{speed}×</b></button><span>Speed</span></div>
        </div>
        <p className="stage-hint keys">Press Space to play or pause, and the arrow keys to skip.</p>
        {note ? <p className="stage-hint" role="status">{note}</p> : null}
        {previous || next ? (
          <nav className="stage-nav" aria-label="Episodes">
            {previous ? <Link ref={previousLink} href={previous.href} data-ink="prev">← {previous.label}</Link> : <span />}
            {next ? <Link ref={nextLink} href={next.href} data-ink="next">{next.label} →</Link> : null}
          </nav>
        ) : null}
        <div className="stage-foot">
          <span className="stage-foot-label">Now listening</span>
          <span className="stage-foot-title" dir="auto">{name}</span>
          <span className="stage-time">{clock(time)} / {length ? clock(length) : "–"}</span>
          <input className="seek" type="range" min={0} max={Math.max(1, Math.floor(length))} value={Math.floor(time)} aria-label="Position" aria-valuetext={`${clock(time)} of ${clock(length)}`} onChange={(e) => seek(Number(e.target.value))} style={{ ["--p" as string]: `${done * 100}%` }} />
        </div>
        <audio ref={audio} src={src} preload="metadata" onLoadedMetadata={restore}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onError={() => setNote("This recording couldn’t be played. Please reload the page.")}
          onTimeUpdate={(e) => { const at = e.currentTarget.currentTime; setTime(at); if (at > 0) store(`pos:${id}`, at) }}
          onEnded={() => { setPlaying(false); store(`pos:${id}`, null); store(`done:${id}`, true) }} />
      </section>
      <section className="room-about">
        <div>
          <h1 dir="auto">{title}</h1>
          <p className="meta">{[series, episode != null ? `Episode ${episode}` : "", speaker, date].filter(Boolean).join("  •  ")}</p>
          {description ? <p dir="auto">{description}</p> : null}
        </div>
        <div className="room-actions">
          {download ? <a className="btn" href={download} download>Download</a> : null}
          <button type="button" className="link plain" onClick={share}>{shared ? "Link copied" : "Share"}</button>
          {time > 0 ? <button type="button" className="link plain" onClick={() => { store(`pos:${id}`, null); seek(0) }}>Start again</button> : null}
        </div>
      </section>
    </div>
  )
}
