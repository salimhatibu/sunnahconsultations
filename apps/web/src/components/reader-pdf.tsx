"use client"
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react"
import { canvasSnapshot, finishFlip, prefersReducedMotion, turnWithFlip, type Snapshot } from "./reader-flip"

export type Theme = "light" | "sepia" | "dark" | "book"
export type ReaderSettings = { theme: Theme; cover: "brown" | "white"; fit: "page" | "width"; spread: boolean; pageTurn: "flip" | "none" }
export type TocEntry = { label: string; page: number; depth: number }
export type Engine = { next(): void; prev(): void; goTo(page: number): void }

type Pdfjs = typeof import("pdfjs-dist")
type Doc = Awaited<ReturnType<Pdfjs["getDocument"]>["promise"]>
type Outline = { title: string; dest: string | unknown[] | null; items: Outline[] }

/** Canvas area browsers will draw reliably (iOS stops near 16.7M pixels). */
const MAX_PIXELS = 12_000_000

async function readOutline(pdf: Doc): Promise<TocEntry[]> {
  const entries: TocEntry[] = []
  const walk = async (items: Outline[], depth: number) => {
    for (const item of items) {
      try {
        const dest = typeof item.dest === "string" ? await pdf.getDestination(item.dest) : item.dest
        if (Array.isArray(dest) && dest[0] != null) {
          const ref = dest[0]
          const index = typeof ref === "object" ? await pdf.getPageIndex(ref as Parameters<Doc["getPageIndex"]>[0]) : Number(ref)
          if (Number.isInteger(index)) entries.push({ label: item.title || `Page ${index + 1}`, page: index + 1, depth })
        }
      } catch { /* A broken entry is skipped. */ }
      if (item.items?.length && depth < 3) await walk(item.items, depth + 1)
    }
  }
  await walk(((await pdf.getOutline().catch(() => null)) as Outline[] | null) ?? [], 0)
  return entries
}

/** The pages on screen: the cover alone, then facing pairs (2-3, 4-5, ...). */
function pagesFor(page: number, total: number, spread: boolean): number[] {
  if (!spread || page <= 1) return [Math.min(Math.max(1, page), total)]
  const left = page % 2 === 0 ? page : page - 1
  return left + 1 <= total ? [left, left + 1] : [left]
}

type Props = {
  ref: Ref<Engine>; slug: string; owner: string; start: number; settings: ReaderSettings; zoom: number
  onReady(total: number, toc: TocEntry[]): void
  onShown(pages: number[]): void
  onError(message: string): void
  onToggleChrome(): void
  onZoom(factor: number): void
}

/** Draws the pages as pictures, marked with the owner's email, and turns them. */
export function PdfPages({ ref, slug, owner, start, settings, zoom, onReady, onShown, onError, onToggleChrome, onZoom }: Props) {
  const stageRef = useRef<HTMLDivElement>(null)
  const pagesRef = useRef<HTMLDivElement>(null)
  const canvases = useRef<(HTMLCanvasElement | null)[]>([])
  const [pdf, setPdf] = useState<Doc | null>(null)
  const [page, setPage] = useState(start)
  const [box, setBox] = useState({ width: 0, height: 0 })
  const [text, setText] = useState("")
  const touch = useRef<{ x: number; y: number } | null>(null)
  const pinch = useRef<{ distance: number; ratio: number } | null>(null)
  // Page turns waiting for a set of pages ("4,5") to finish drawing.
  const drawn = useRef(new Map<string, (() => void)[]>())
  // Where the reader is looking in a zoomed page, as a share of its width and height.
  const focus = useRef({ x: 0.5, y: 0 })
  const lastZoom = useRef(zoom)

  const spread = settings.spread && settings.fit === "page" && box.width >= 900 && box.width > box.height * 1.15
  const total = pdf?.numPages ?? 0
  const shown = total ? pagesFor(page, total, spread) : []
  const key = shown.join(",")
  const tight = spread && settings.theme === "book"

  const state = useRef({ page, total, shown, spread, zoom, settings })
  const calls = useRef({ onReady, onShown, onError })
  useEffect(() => {
    state.current = { page, total, shown, spread, zoom, settings }
    calls.current = { onReady, onShown, onError }
  })

  /** Turns to a page, with the page flip when it fits: whole pages, not zoomed, motion allowed. */
  async function turnTo(target: number, direction: "next" | "prev") {
    const n = state.current
    const to = Math.min(Math.max(1, target), n.total || 1)
    const next = pagesFor(to, n.total, n.spread)
    if (!n.total || next.join(",") === n.shown.join(",")) return
    const stage = stageRef.current?.closest<HTMLElement>(".rd-stage")
    if (!stage || n.settings.pageTurn !== "flip" || n.settings.fit !== "page" || n.zoom !== 1 || prefersReducedMotion()) {
      finishFlip()
      return setPage(to)
    }
    await turnWithFlip({
      stage,
      direction,
      turn: () => new Promise<boolean>((resolve) => {
        const k = next.join(",")
        const timer = setTimeout(() => resolve(true), 2500)
        drawn.current.set(k, [...(drawn.current.get(k) ?? []), () => (clearTimeout(timer), resolve(true))])
        setPage(to)
      }),
      capture: (): Snapshot | null => {
        const pages = canvases.current.slice(0, state.current.shown.length).map((c) => (c ? canvasSnapshot(c) : null))
        return pages.length && pages.every((p) => p !== null) ? { pages: pages as Snapshot["pages"] } : null
      },
    })
  }
  const forward = () => { const { shown: s, page: p } = state.current; void turnTo((s[s.length - 1] ?? p) + 1, "next") }
  const backward = () => { const { shown: s, spread: two, page: p } = state.current; const first = s[0] ?? p; void turnTo(two && first > 2 ? first - 2 : first - 1, "prev") }
  useImperativeHandle(ref, () => ({ next: forward, prev: backward, goTo: (n) => { finishFlip(); setPage(Math.min(Math.max(1, n), state.current.total || 1)) } }))

  useEffect(() => {
    let gone = false
    let task: { destroy(): Promise<void> } | null = null
    ;(async () => {
      // The legacy build also runs on older phones.
      const pdfjs = (await import("pdfjs-dist/legacy/build/pdf.mjs")) as Pdfjs
      if (gone) return
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString()
      const t = pdfjs.getDocument({ url: `/api/library/${slug}/file`, disableAutoFetch: true, disableStream: true, rangeChunkSize: 262_144, cMapUrl: "/pdfjs/cmaps/", standardFontDataUrl: "/pdfjs/standard_fonts/", wasmUrl: "/pdfjs/wasm/", iccUrl: "/pdfjs/iccs/" })
      task = t
      const doc = await t.promise
      const toc = await readOutline(doc)
      if (gone) return
      setPdf(doc)
      setPage((p) => Math.min(Math.max(1, p), doc.numPages))
      calls.current.onReady(doc.numPages, toc)
    })().catch((e: { status?: number }) => {
      if (!gone) calls.current.onError(e?.status === 401 ? "Please sign in again to keep reading." : e?.status === 404 ? "This book is no longer in your library." : "We couldn’t open this book. Please check your connection and reload.")
    })
    return () => { gone = true; void task?.destroy() }
  }, [slug])

  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    const o = new ResizeObserver(([{ contentRect: r }]) => setBox((b) => (Math.abs(b.width - r.width) < 2 && Math.abs(b.height - r.height) < 2 ? b : { width: r.width, height: r.height })))
    o.observe(el)
    return () => o.disconnect()
  }, [])

  useEffect(() => { if (key) calls.current.onShown(key.split(",").map(Number)) }, [key])

  // Each page is drawn off screen and copied in whole, so it never shows blank while turning or zooming.
  useEffect(() => {
    if (!pdf || !key || !box.width || !box.height) return
    let gone = false
    const tasks: { cancel(): void }[] = []
    const numbers = key.split(",").map(Number)
    const pad = box.width < 640 ? 12 : 32
    const availW = (box.width - pad * 2 - (numbers.length - 1) * (tight ? 0 : 4)) / numbers.length
    const availH = box.height - pad * 2
    ;(async () => {
      const words: string[] = []
      for (const [i, number] of numbers.entries()) {
        const p = await pdf.getPage(number)
        if (gone) return
        const base = p.getViewport({ scale: 1 })
        const scale = (settings.fit === "width" ? Math.min(availW, 1100) / base.width : Math.min(availW / base.width, availH / base.height)) * zoom
        const ratio = Math.max(0.5, Math.min(window.devicePixelRatio || 1, 2.5, Math.sqrt(MAX_PIXELS / (base.width * base.height * scale * scale))))
        const viewport = p.getViewport({ scale: scale * ratio })
        const scratch = document.createElement("canvas")
        scratch.width = Math.floor(viewport.width)
        scratch.height = Math.floor(viewport.height)
        const g = scratch.getContext("2d")
        if (!g) return
        const task = p.render({ canvas: scratch, canvasContext: g, viewport })
        tasks.push(task)
        if (!(await task.promise.then(() => true).catch(() => false)) || gone) return
        g.save()
        g.translate(scratch.width / 2, scratch.height / 2); g.rotate(-Math.PI / 6)
        g.font = `${Math.round(scratch.width / 30)}px sans-serif`; g.textAlign = "center"; g.fillStyle = "rgba(105,30,50,.11)"
        for (const y of [-0.32, 0, 0.32]) g.fillText(owner, 0, y * scratch.height)
        g.restore()
        const canvas = canvases.current[i]
        if (!canvas) continue
        canvas.width = scratch.width
        canvas.height = scratch.height
        canvas.style.width = `${Math.floor(viewport.width / ratio)}px`
        canvas.style.height = `${Math.floor(viewport.height / ratio)}px`
        canvas.getContext("2d")?.drawImage(scratch, 0, 0)
        scratch.width = 0
        words.push((await p.getTextContent()).items.map((t) => ("str" in t ? t.str : "")).join(" ").trim())
      }
      if (gone) return
      setText(words.join(" "))
      // Keep the same spot in view after a zoom.
      const el = stageRef.current
      if (el && lastZoom.current !== zoom) {
        lastZoom.current = zoom
        if (zoom !== 1) {
          el.scrollLeft = focus.current.x * el.scrollWidth - el.clientWidth / 2
          el.scrollTop = focus.current.y * el.scrollHeight - el.clientHeight / 2
        }
      }
      for (const done of drawn.current.get(key) ?? []) done()
      drawn.current.delete(key)
      const after = numbers[numbers.length - 1] + 1
      if (after <= pdf.numPages) void pdf.getPage(after).catch(() => undefined)
    })().catch(() => { if (!gone) calls.current.onError("We couldn’t show this page. Please reload.") })
    return () => { gone = true; for (const t of tasks) t.cancel() }
  }, [pdf, key, box.width, box.height, settings.fit, zoom, tight, owner])

  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    const remember = () => {
      if (el.scrollWidth && el.scrollHeight) focus.current = { x: (el.scrollLeft + el.clientWidth / 2) / el.scrollWidth, y: (el.scrollTop + el.clientHeight / 2) / el.scrollHeight }
    }
    el.addEventListener("scroll", remember, { passive: true })
    return () => el.removeEventListener("scroll", remember)
  }, [])
  useEffect(() => { stageRef.current?.scrollTo({ top: 0 }) }, [page, settings.fit])
  useEffect(() => {
    finishFlip()
    if (zoom === 1) stageRef.current?.scrollTo({ top: 0, left: 0 })
  }, [zoom])

  const distance = (t: React.TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY)

  return (
    <div
      ref={stageRef}
      className={`rd-pdf${settings.fit === "width" ? " rd-pdf-scroll" : ""}${zoom !== 1 ? " rd-pdf-zoomed" : ""}`}
      onClick={(e) => { if (e.detail === 1) onToggleChrome() }}
      onTouchStart={(e) => {
        if (e.touches.length === 2) { touch.current = null; pinch.current = { distance: distance(e.touches), ratio: 1 }; return }
        const t = e.touches[0]
        touch.current = t && !pinch.current ? { x: t.clientX, y: t.clientY } : null
      }}
      onTouchMove={(e) => {
        const p = pinch.current
        if (!p || e.touches.length !== 2) return
        p.ratio = Math.min(Math.max(distance(e.touches) / p.distance, 0.5 / zoom), 4 / zoom)
        if (pagesRef.current) pagesRef.current.style.transform = `scale(${p.ratio})`
      }}
      onTouchEnd={(e) => {
        const p = pinch.current
        if (p) {
          if (e.touches.length) return
          pinch.current = null
          if (pagesRef.current) pagesRef.current.style.transform = ""
          if (Math.abs(p.ratio - 1) > 0.04) onZoom(p.ratio)
          return
        }
        const from = touch.current, t = e.changedTouches[0]
        touch.current = null
        // Swipes turn pages only with the whole page in view; zoomed in, a swipe moves around the page.
        if (!from || !t || settings.fit === "width" || zoom > 1) return
        const dx = t.clientX - from.x
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(t.clientY - from.y)) {
          e.preventDefault()
          if (dx < 0) forward()
          else backward()
        }
      }}
    >
      <div ref={pagesRef} className={`rd-pdf-pages${shown.length > 1 ? " is-spread" : ""}`}>
        {shown.map((number, i) => <canvas key={`${i}-${shown.length}`} ref={(el) => { canvases.current[i] = el }} className="rd-pdf-page" aria-hidden="true" />)}
      </div>
      <p className="sr" aria-live="polite">{text}</p>
    </div>
  )
}
