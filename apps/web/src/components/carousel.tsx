"use client"
/* eslint-disable @next/next/no-img-element */
import { mediaUrl } from "@sc/ui"
import Link from "next/link"
import { useRef, useState } from "react"

export type Slide = { slug: string; title: string; description: string; meta: string; image: string | null }

/** The stacked recordings from the design. Swipe, drag or use the arrows. */
export function Carousel({ slides }: { slides: Slide[] }) {
  const [at, setAt] = useState(0)
  const [drag, setDrag] = useState(0)
  const from = useRef<number | null>(null)
  const moved = useRef(false)
  const n = slides.length
  const go = (step: number) => setAt((i) => (i + step + n) % n)
  const slide = slides[at]
  const two = (x: number) => String(x).padStart(2, "0")
  const end = () => {
    if (Math.abs(drag) > 60) go(drag < 0 ? 1 : -1)
    from.current = null
    setDrag(0)
  }
  return (
    <section className="reel" aria-roledescription="carousel" aria-label="Class recordings">
      <Link href={`/recordings/${slide.slug}`} className="stack" draggable={false} aria-label={`Watch ${slide.title}`}
        onPointerDown={(e) => { if (n > 1) { from.current = e.clientX; moved.current = false } }}
        onPointerMove={(e) => {
          if (from.current === null) return
          const dx = e.clientX - from.current
          if (Math.abs(dx) > 6 && !moved.current) { moved.current = true; e.currentTarget.setPointerCapture(e.pointerId) }
          if (moved.current) setDrag(dx)
        }}
        onPointerUp={end} onPointerCancel={end}
        onClick={(e) => { if (moved.current) { e.preventDefault(); moved.current = false } }}>
        {slides.map((s, i) => {
          const depth = (i - at + n) % n
          return (
            <span key={s.slug} className="card3" data-depth={Math.min(depth, 3)} style={depth === 0 && drag ? { transform: `translateX(${drag * 0.6}px)`, transition: "none" } : undefined}>
              {s.image ? <img src={mediaUrl(s.image, true) ?? ""} alt="" draggable={false} /> : null}
            </span>
          )
        })}
        <span className="play"><img src="/art/play-small.svg" alt="" width={27} height={29} draggable={false} /></span>
      </Link>
      <div className="reel-text">
        <div aria-live="polite" className="reel-copy">
          <p className="reel-meta">{slide.meta}</p>
          <h3>{slide.title}</h3>
          <p>{slide.description}</p>
        </div>
        <Link href={`/recordings/${slide.slug}`} className="link" style={{ fontSize: 18 }}>Watch recording</Link>
        {n > 1 ? (
          <div className="reel-nav">
            <button type="button" aria-label="Previous recording" onClick={() => go(-1)}>←</button>
            <span>{two(at + 1)}  /  {two(n)}</span>
            <button type="button" aria-label="Next recording" onClick={() => go(1)}>→</button>
          </div>
        ) : null}
      </div>
    </section>
  )
}
