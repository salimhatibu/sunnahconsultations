"use client"
import Link from "next/link"
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist"
import { useCallback, useEffect, useRef, useState } from "react"

const ZOOMS = [1, 1.25, 1.5, 2, 2.5]

/** Shows a bought book one page at a time as a picture, marked with the owner's email. There is no download, print or copy. */
export function Reader({ slug, title, owner, start, bookmarks: saved }: { slug: string; title: string; owner: string; start: number; bookmarks: number[] }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null)
  const [page, setPage] = useState(start)
  const [zoom, setZoom] = useState(0)
  const [width, setWidth] = useState(0)
  const [marks, setMarks] = useState(saved)
  const [text, setText] = useState("")
  const [error, setError] = useState("")
  const total = doc?.numPages ?? 0
  const now = Math.min(Math.max(1, page), total || page)

  useEffect(() => {
    let gone = false
    let task: { destroy(): Promise<void> } | null = null
    import("pdfjs-dist").then((pdfjs) => {
      if (gone) return
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString()
      const t = pdfjs.getDocument({ url: `/api/library/${slug}/file`, disableAutoFetch: true, disableStream: true, rangeChunkSize: 262_144, cMapUrl: "/pdfjs/cmaps/", standardFontDataUrl: "/pdfjs/standard_fonts/", wasmUrl: "/pdfjs/wasm/", iccUrl: "/pdfjs/iccs/" })
      task = t
      return t.promise.then((d) => { if (!gone) setDoc(d) })
    }).catch((e: { status?: number }) => { if (!gone) setError(e?.status === 401 ? "Please sign in again to keep reading." : e?.status === 404 ? "This book is no longer in your library." : "We couldn’t open this book. Please check your connection and reload.") })
    return () => { gone = true; void task?.destroy() }
  }, [slug])

  useEffect(() => {
    const el = stage.current
    if (!el) return
    const o = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)))
    o.observe(el)
    return () => o.disconnect()
  }, [])

  useEffect(() => {
    if (!doc || !width || !canvas.current) return
    let render: RenderTask | null = null
    let gone = false
    const c = canvas.current
    doc.getPage(now).then(async (p) => {
      if (gone) return
      const base = p.getViewport({ scale: 1 })
      const fit = Math.min(width / base.width, Math.max(420, window.innerHeight - 170) / base.height)
      const css = (width < 700 ? width / base.width : fit) * ZOOMS[zoom]
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      const view = p.getViewport({ scale: css * ratio })
      c.width = Math.floor(view.width); c.height = Math.floor(view.height)
      c.style.width = `${Math.floor(view.width / ratio)}px`; c.style.height = `${Math.floor(view.height / ratio)}px`
      const g = c.getContext("2d")
      if (!g) return
      render = p.render({ canvas: c, canvasContext: g, viewport: view })
      await render.promise
      if (gone) return
      g.save()
      g.translate(c.width / 2, c.height / 2); g.rotate(-Math.PI / 6)
      g.font = `${Math.round(c.width / 30)}px sans-serif`; g.textAlign = "center"; g.fillStyle = "rgba(105,30,50,.11)"
      for (const y of [-0.32, 0, 0.32]) g.fillText(owner, 0, y * c.height)
      g.restore()
      const content = await p.getTextContent()
      if (!gone) setText(content.items.map((i) => ("str" in i ? i.str : "")).join(" ").trim())
    }).catch((e: { name?: string }) => { if (!gone && e?.name !== "RenderingCancelledException") setError("We couldn’t show this page. Please reload.") })
    return () => { gone = true; render?.cancel() }
  }, [doc, now, zoom, width, owner])

  useEffect(() => {
    if (!total) return
    const t = setTimeout(() => {
      void fetch(`/api/library/${slug}/progress`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ page: now, percent: Math.round((now / total) * 100), bookmarks: marks }), keepalive: true }).catch(() => {})
    }, 900)
    return () => clearTimeout(t)
  }, [slug, now, total, marks])

  const go = useCallback((n: number) => { if (total) { setPage(Math.min(total, Math.max(1, n))); stage.current?.scrollTo({ top: 0 }) } }, [total])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && ["p", "s"].includes(e.key.toLowerCase())) return e.preventDefault()
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return
      if (e.key === "ArrowRight" || e.key === "PageDown") go(now + 1)
      if (e.key === "ArrowLeft" || e.key === "PageUp") go(now - 1)
    }
    window.addEventListener("keydown", key)
    return () => window.removeEventListener("keydown", key)
  }, [go, now])
  const swipe = useRef(0)
  const marked = marks.includes(now)
  return (
    <div className="reader" onContextMenu={(e) => e.preventDefault()}>
      <header className="reader-top">
        <Link href="/account" className="back">←  <span>Your books</span></Link>
        <h1>{title}</h1>
        <div className="row">
          <button type="button" aria-label="Zoom out" disabled={zoom === 0} onClick={() => setZoom(zoom - 1)}>−</button>
          <button type="button" aria-label="Zoom in" disabled={zoom === ZOOMS.length - 1} onClick={() => setZoom(zoom + 1)}>+</button>
          <button type="button" className="mark" aria-pressed={marked} disabled={!total} onClick={() => setMarks(marked ? marks.filter((m) => m !== now) : [...marks, now].sort((a, b) => a - b))}>{marked ? "Bookmarked" : "Bookmark"}</button>
        </div>
      </header>
      <div className="reader-stage" ref={stage} onTouchStart={(e) => { swipe.current = e.touches.length === 1 && zoom === 0 ? e.touches[0].clientX : 0 }} onTouchEnd={(e) => { const dx = e.changedTouches[0].clientX - swipe.current; if (swipe.current && Math.abs(dx) > 60) go(now + (dx < 0 ? 1 : -1)) }}>
        {error ? <p className="note bad" role="alert">{error}</p> : doc ? null : <p role="status">Opening your book…</p>}
        <canvas ref={canvas} hidden={!doc || Boolean(error)} aria-hidden="true" />
        <p className="sr" aria-live="polite">{total ? `Page ${now} of ${total}. ${text}` : ""}</p>
      </div>
      <footer className="reader-foot">
        <button type="button" className="btn white" disabled={now <= 1} onClick={() => go(now - 1)}>←<span className="sr">Previous page</span></button>
        <label className="reader-pos"><span className="sr">Page</span><input type="range" min={1} max={total || 1} value={now} onChange={(e) => go(Number(e.target.value))} disabled={!total} /><output>{total ? `${now} / ${total}` : "…"}</output></label>
        {marks.length ? <select className="input" aria-label="Go to a bookmark" value="" onChange={(e) => go(Number(e.target.value))}><option value="">Bookmarks</option>{marks.map((m) => <option key={m} value={m}>Page {m}</option>)}</select> : null}
        <button type="button" className="btn white" disabled={!total || now >= total} onClick={() => go(now + 1)}>→<span className="sr">Next page</span></button>
      </footer>
      <p className="print-only">This book can only be read on this website.</p>
    </div>
  )
}
