"use client"
/* eslint-disable @next/next/no-img-element */
import Link from "next/link"
import { useCallback, useEffect, useRef, useState } from "react"
import { finishFlip } from "./reader-flip"
import { PdfPages, type Engine, type ReaderSettings, type TocEntry } from "./reader-pdf"

const SETTINGS_KEY = "sc-reader-settings"
const DEFAULTS: ReaderSettings = { theme: "light", cover: "brown", fit: "page", spread: true, pageTurn: "flip" }
const THEMES = [["light", "White"], ["sepia", "Sepia"], ["dark", "Dark"], ["book", "Book"]] as const
/** The "book" theme's paper and ink: warm and low in blue light, like black ink on cream stock. */
const PAPER = "#f1e8d4", INK = "#2a241d"
const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3, 4]
const clampZoom = (z: number) => Math.min(4, Math.max(0.5, Math.round(z * 20) / 20))

const ICONS = {
  back: "M15 18l-6-6 6-6", list: "M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01", bookmark: "M6 3h12v18l-6-4.5L6 21z",
  type: "M4 20l5-14 5 14M6 15h6M15 20l3-8 3 8M16 17.5h4", expand: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5", shrink: "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5",
  close: "M6 6l12 12M18 6L6 18", next: "M9 18l6-6-6-6", minus: "M5 12h14", plus: "M12 5v14M5 12h14", lock: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
}
const Icon = ({ name, fill }: { name: keyof typeof ICONS; fill?: boolean }) => <svg className="rd-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d={ICONS[name]} fill={fill ? "currentColor" : undefined} /></svg>

function readSettings(): ReaderSettings {
  try {
    const s = { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}") as Partial<ReaderSettings>) }
    return THEMES.some(([id]) => id === s.theme) ? s : { ...s, theme: DEFAULTS.theme }
  } catch { return DEFAULTS }
}

/** Every pixel becomes a tone between the ink and the paper, by its brightness. */
function PrintFilter() {
  const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const paper = channels(PAPER), ink = channels(INK)
  const rows = paper.map((p, c) => [...[0.2126, 0.7152, 0.0722].map((l) => ((p - ink[c]) * l).toFixed(4)), "0", ink[c].toFixed(4)].join(" "))
  return <svg className="rd-print-defs" aria-hidden="true" focusable="false"><filter id="rd-print" colorInterpolationFilters="sRGB"><feColorMatrix type="matrix" values={`${rows.join(" ")} 0 0 0 1 0`} /></filter></svg>
}

function Segment<T extends string | boolean>({ label, value, options, onPick }: { label: string; value: T; options: [T, string][]; onPick: (v: T) => void }) {
  return (
    <>
      <p className="rd-settings-label">{label}</p>
      <div className="rd-segment" role="group" aria-label={label}>{options.map(([v, name]) => <button key={name} type="button" className={value === v ? "is-on" : ""} aria-pressed={value === v} onClick={() => onPick(v)}>{name}</button>)}</div>
    </>
  )
}

type Props = { slug: string; title: string; cover: string | null; owner: string; start: number; bookmarks: number[] }

/** A bought book: themes, one or two pages, page turns, zoom and full screen. There is no download, print or copy. */
export function Reader({ slug, title, cover, owner, start, bookmarks: saved }: Props) {
  const [settings, setSettings] = useState(DEFAULTS)
  const [chrome, setChrome] = useState(true)
  const [panel, setPanel] = useState<null | "contents" | "settings">(null)
  const [tab, setTab] = useState<"contents" | "bookmarks">("contents")
  const [toc, setToc] = useState<TocEntry[]>([])
  const [total, setTotal] = useState(0)
  const [shown, setShown] = useState<number[]>([])
  const [marks, setMarks] = useState(saved)
  const [error, setError] = useState("")
  const [scrub, setScrub] = useState<number | null>(null)
  const [zoom, setZoom] = useState(1)
  const [full, setFull] = useState(false)
  const [canFull, setCanFull] = useState(false)
  const engine = useRef<Engine>(null)
  const root = useRef<HTMLDivElement>(null)
  const hide = useRef<ReturnType<typeof setTimeout>>(undefined)

  const page = shown[0] ?? start
  const last = shown[shown.length - 1] ?? page
  const label = !total ? "" : shown.length > 1 ? `Pages ${page}–${last} of ${total}` : `Page ${page} of ${total}`
  const chapter = toc.filter((t) => t.page <= last).at(-1)?.label ?? ""
  const percent = total ? Math.round((last / total) * 100) : 0

  // Read after the first paint, so the server and the browser draw the same thing first.
  useEffect(() => {
    const t = setTimeout(() => { setSettings(readSettings()); setCanFull(Boolean(document.fullscreenEnabled)) })
    const changed = () => setFull(Boolean(document.fullscreenElement))
    document.addEventListener("fullscreenchange", changed)
    return () => { clearTimeout(t); document.removeEventListener("fullscreenchange", changed) }
  }, [])
  const update = (patch: Partial<ReaderSettings>) => {
    finishFlip()
    const next = { ...settings, ...patch }
    setSettings(next)
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(next)) } catch { /* Private browsing: kept for this visit only. */ }
  }

  // Saving: shortly after the pages stop turning, and when the tab is put away.
  const pending = useRef<string | null>(null)
  const save = useCallback(() => {
    if (!pending.current) return
    const body = pending.current
    pending.current = null
    void fetch(`/api/library/${slug}/progress`, { method: "PUT", headers: { "content-type": "application/json" }, body, keepalive: true }).catch(() => {})
  }, [slug])
  useEffect(() => {
    if (!total) return
    pending.current = JSON.stringify({ page, percent, bookmarks: marks })
    const t = setTimeout(save, 900)
    return () => clearTimeout(t)
  }, [page, percent, marks, total, save])
  useEffect(() => {
    window.addEventListener("pagehide", save)
    document.addEventListener("visibilitychange", save)
    return () => { window.removeEventListener("pagehide", save); document.removeEventListener("visibilitychange", save); save() }
  }, [save])

  // The bars fade away while reading; a tap in the middle, or the mouse near the top or bottom, brings them back.
  const showChrome = useCallback(() => {
    setChrome(true)
    clearTimeout(hide.current)
    hide.current = setTimeout(() => setChrome(false), 4000)
  }, [])
  const toggleChrome = () => { clearTimeout(hide.current); setChrome((c) => !c) }
  useEffect(() => () => clearTimeout(hide.current), [])

  const zoomBy = useCallback((factor: number) => { finishFlip(); setZoom((z) => clampZoom(z * factor)) }, [])
  const zoomStep = useCallback((direction: 1 | -1) => {
    finishFlip()
    setZoom((z) => (direction > 0 ? ZOOM_STEPS.find((s) => s > z + 0.01) : ZOOM_STEPS.findLast((s) => s < z - 0.01)) ?? z)
  }, [])
  // Ctrl + scroll (and trackpad pinch) zooms the book, not the whole site.
  useEffect(() => {
    const el = root.current
    const wheel = (e: WheelEvent) => { if (e.ctrlKey) { e.preventDefault(); zoomBy(Math.exp(-e.deltaY * 0.01)) } }
    el?.addEventListener("wheel", wheel, { passive: false })
    return () => el?.removeEventListener("wheel", wheel)
  }, [zoomBy])

  // The screen shield covers the book while the window is away or a screenshot shortcut is held.
  // Browsers can't block screenshots; this stops most casual ones, and the mark on each page covers the rest.
  // The class is set directly so it lands before the shortcut completes.
  useEffect(() => {
    const el = root.current
    if (!el) return
    const why = { away: false, keys: false }
    const apply = () => el.classList.toggle("rd-shielded", why.away || why.keys)
    const away = () => setTimeout(() => { why.away = document.hidden || !document.hasFocus(); apply() })
    const back = () => { why.away = document.hidden; why.keys = false; apply() }
    const down = (e: KeyboardEvent) => { why.keys = e.key === "PrintScreen" || e.metaKey || e.key === "Meta" || (e.ctrlKey && e.shiftKey); apply() }
    const up = (e: KeyboardEvent) => {
      if (e.key === "PrintScreen") {
        void navigator.clipboard?.writeText("").catch(() => undefined)
        why.keys = true
        setTimeout(() => { why.keys = false; apply() }, 1500)
      } else why.keys = e.key !== "Meta" && (e.metaKey || (e.ctrlKey && e.shiftKey))
      apply()
    }
    const pointer = () => { why.away = false; why.keys = false; apply() }
    window.addEventListener("blur", away)
    window.addEventListener("focus", back)
    document.addEventListener("visibilitychange", away)
    window.addEventListener("keydown", down, true)
    window.addEventListener("keyup", up, true)
    el.addEventListener("pointerdown", pointer, true)
    return () => {
      window.removeEventListener("blur", away)
      window.removeEventListener("focus", back)
      document.removeEventListener("visibilitychange", away)
      window.removeEventListener("keydown", down, true)
      window.removeEventListener("keyup", up, true)
      el.removeEventListener("pointerdown", pointer, true)
    }
  }, [])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase()
      if (e.ctrlKey || e.metaKey) { if (["p", "s", "c", "a", "u"].includes(k)) e.preventDefault(); return }
      if (k === "escape") return setPanel(null)
      const at = (e.target as HTMLElement).tagName
      if (/^(INPUT|SELECT|TEXTAREA)$/.test(at) || (k === " " && /^(BUTTON|A)$/.test(at))) return
      if (["+", "=", "-", "0"].includes(k)) { e.preventDefault(); if (k === "0") setZoom(1); else zoomStep(k === "-" ? -1 : 1) }
      else if (["arrowright", "pagedown", " "].includes(k)) { e.preventDefault(); engine.current?.next() }
      else if (["arrowleft", "pageup"].includes(k)) { e.preventDefault(); engine.current?.prev() }
    }
    window.addEventListener("keydown", key)
    // The site behind the reader must not scroll.
    document.documentElement.classList.add("rd-open")
    return () => { window.removeEventListener("keydown", key); document.documentElement.classList.remove("rd-open") }
  }, [zoomStep])

  const marked = marks.includes(page)
  const toggleMark = () => setMarks(marked ? marks.filter((m) => m !== page) : [...marks, page].sort((a, b) => a - b))
  const goTo = (n: number) => { engine.current?.goTo(n); setPanel(null) }
  const fullscreen = () => { if (document.fullscreenElement) void document.exitFullscreen(); else void root.current?.requestFullscreen().catch(() => undefined) }
  const at = scrub ?? last
  const progress = total > 1 ? ((at - 1) / (total - 1)) * 100 : 0
  const seek = () => { if (scrub !== null) engine.current?.goTo(scrub); setScrub(null) }

  return (
    <>
      <div
        ref={root}
        className={`rd rd-${settings.theme}${settings.theme === "book" ? ` rd-cover-${settings.cover}` : ""}${chrome ? " rd-chrome" : ""}`}
        onContextMenu={(e) => e.preventDefault()} onCopy={(e) => e.preventDefault()} onDragStart={(e) => e.preventDefault()}
        onPointerMove={(e) => { if (e.pointerType === "mouse" && (e.clientY < 80 || e.clientY > window.innerHeight - 110)) showChrome() }}
      >
        {settings.theme === "book" ? <PrintFilter /> : null}
        <header className="rd-top">
          <Link href="/account" className="rd-btn rd-back"><Icon name="back" /><span>Your books</span></Link>
          <div className="rd-heading"><h1 className="rd-title">{title}</h1></div>
          <div className="rd-actions">
            <button type="button" className={`rd-btn${panel === "contents" ? " is-on" : ""}`} aria-label="Contents and bookmarks" aria-expanded={panel === "contents"} onClick={() => setPanel(panel === "contents" ? null : "contents")}><Icon name="list" /></button>
            <button type="button" className={`rd-btn${marked ? " is-on" : ""}`} aria-label="Bookmark this page" aria-pressed={marked} disabled={!total} onClick={toggleMark}><Icon name="bookmark" fill={marked} /></button>
            <button type="button" className={`rd-btn${panel === "settings" ? " is-on" : ""}`} aria-label="Display settings" aria-expanded={panel === "settings"} onClick={() => setPanel(panel === "settings" ? null : "settings")}><Icon name="type" /></button>
            {canFull ? <button type="button" className="rd-btn" aria-label={full ? "Exit full screen" : "Full screen"} onClick={fullscreen}><Icon name={full ? "shrink" : "expand"} /></button> : null}
          </div>
        </header>

        <div className="rd-stage">
          <PdfPages ref={engine} slug={slug} owner={owner} start={start} settings={settings} zoom={zoom} onReady={(n, entries) => { setTotal(n); setToc(entries); showChrome() }} onShown={setShown} onError={setError} onToggleChrome={toggleChrome} onZoom={zoomBy} />
          <button type="button" className="rd-zone rd-zone-prev" aria-label="Previous page" onClick={() => engine.current?.prev()}><Icon name="back" /></button>
          <button type="button" className="rd-zone rd-zone-next" aria-label="Next page" onClick={() => engine.current?.next()}><Icon name="next" /></button>
          {total ? (
            <div className="rd-zoom" role="group" aria-label="Zoom">
              <button type="button" className="rd-btn" aria-label="Zoom out" onClick={() => zoomStep(-1)}><Icon name="minus" /></button>
              <button type="button" className="rd-zoom-level" title="Reset zoom" onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</button>
              <button type="button" className="rd-btn" aria-label="Zoom in" onClick={() => zoomStep(1)}><Icon name="plus" /></button>
            </div>
          ) : null}
          {error ? (
            <div className="rd-status rd-status-error" role="alert"><p>{error}</p><div className="rd-status-actions"><button type="button" className="btn" onClick={() => window.location.reload()}>Try again</button><Link href="/account" className="btn white">Your books</Link></div></div>
          ) : !total ? <div className="rd-status" role="status"><span className="rd-spinner" aria-hidden="true" />Opening your book…</div> : null}
        </div>

        <footer className="rd-bottom">
          <p className="rd-chapter">{chapter || " "}</p>
          <input className="rd-scrub" type="range" min={1} max={total || 1} value={at} disabled={!total} aria-label="Page" style={{ ["--rd-progress" as string]: `${progress}%` }} onChange={(e) => setScrub(Number(e.target.value))} onPointerUp={seek} onKeyUp={seek} />
          <p className="rd-meta"><span>{scrub !== null ? `Page ${scrub} of ${total}` : label}</span><span className="rd-licence">Licensed to {owner}</span></p>
        </footer>

        <div className="rd-shield" aria-hidden="true"><Icon name="lock" /><p className="rd-shield-title">Reading paused</p><p>The book is hidden while you’re away from it or a screenshot key is pressed. Click or tap to keep reading.</p></div>

        {panel === "contents" ? (
          <>
            <button type="button" className="rd-scrim" aria-label="Close contents" onClick={() => setPanel(null)} />
            <aside className="rd-drawer" aria-label="Contents and bookmarks">
              <div className="rd-drawer-head">
                <div className="rd-drawer-book">{cover ? <img src={cover} alt="" /> : null}<div><p className="rd-title">{title}</p><p className="rd-author">{percent}% read</p></div></div>
                <button type="button" className="rd-btn" aria-label="Close" onClick={() => setPanel(null)}><Icon name="close" /></button>
              </div>
              <div className="rd-tabs" role="tablist">
                <button type="button" role="tab" aria-selected={tab === "contents"} onClick={() => setTab("contents")}>Contents</button>
                <button type="button" role="tab" aria-selected={tab === "bookmarks"} onClick={() => setTab("bookmarks")}>Bookmarks{marks.length ? ` (${marks.length})` : ""}</button>
              </div>
              {tab === "contents" ? (toc.length ? (
                <ol className="rd-toc">{toc.map((t, i) => <li key={i} style={{ paddingInlineStart: `${t.depth}rem` }}><button type="button" className={t.label === chapter ? "is-current" : ""} onClick={() => goTo(t.page)}><span>{t.label}</span><span className="rd-toc-page">{t.page}</span></button></li>)}</ol>
              ) : <p className="rd-empty">This book has no contents list. Use the slider below to move through it.</p>) : marks.length ? (
                <ol className="rd-toc">{marks.map((m) => <li key={m} className="rd-mark"><button type="button" onClick={() => goTo(m)}><span>{toc.filter((t) => t.page <= m).at(-1)?.label ?? `Page ${m}`}</span><span className="rd-toc-page">{m}</span></button><button type="button" className="rd-mark-remove" aria-label={`Remove bookmark on page ${m}`} onClick={() => setMarks(marks.filter((x) => x !== m))}><Icon name="close" /></button></li>)}</ol>
              ) : <p className="rd-empty">No bookmarks yet. Tap the bookmark at the top to save your place.</p>}
            </aside>
          </>
        ) : null}

        {panel === "settings" ? (
          <>
            <button type="button" className="rd-scrim rd-scrim-clear" aria-label="Close settings" onClick={() => setPanel(null)} />
            <div className="rd-settings" role="dialog" aria-label="Display settings">
              <p className="rd-settings-label">Theme</p>
              <div className="rd-swatches">{THEMES.map(([id, name]) => <button key={id} type="button" className={`rd-swatch rd-swatch-${id}${id === "book" ? ` rd-swatch-cover-${settings.cover}` : ""}${settings.theme === id ? " is-on" : ""}`} aria-pressed={settings.theme === id} onClick={() => update({ theme: id })}><span>{name}</span></button>)}</div>
              {settings.theme === "book" ? <><Segment label="Cover" value={settings.cover} options={[["brown", "Brown cloth"], ["white", "White linen"]]} onPick={(v) => update({ cover: v })} /><p className="rd-settings-note">Printed in black on warm, cream paper, with blue light taken out.</p></> : null}
              <Segment label="Page fit" value={settings.fit} options={[["page", "Whole page"], ["width", "Fit width"]]} onPick={(v) => update({ fit: v })} />
              <Segment label="Page turn" value={settings.pageTurn} options={[["flip", "Flip"], ["none", "Instant"]]} onPick={(v) => update({ pageTurn: v })} />
              <Segment label="Layout" value={settings.spread} options={[[false, "One page"], [true, "Two pages"]]} onPick={(v) => update({ spread: v })} />
              <p className="rd-settings-note">Two pages appear on wide screens.</p>
            </div>
          </>
        ) : null}
      </div>
      <p className="print-only">This book can only be read on this website.</p>
    </>
  )
}
