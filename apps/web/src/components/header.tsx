"use client"
/* eslint-disable @next/next/no-img-element */
import { Logo } from "@sc/ui"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useRef, useState } from "react"

const LINKS = [["/", "Home"], ["/classes", "Live classes"], ["/recordings", "Recordings"], ["/books", "Bookshop"], ["/about", "About"]] as const
/** The two kinds of recording, under "Recordings". */
const RECORDINGS = [["/recordings", "sunnahconsultations", "Class recordings"], ["/duroos", "Duroos", "Free lessons and series"]] as const

export function Header({ count, offer }: { count: number; offer: string | null }) {
  const path = usePathname()
  // The menu belongs to the page it was opened on, so moving to another page closes it.
  const [openOn, setOpenOn] = useState<string | null>(null)
  const open = openOn === path
  const [droppedOn, setDroppedOn] = useState<string | null>(null)
  const dropped = droppedOn === path
  const drop = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!dropped) return
    const away = (e: PointerEvent) => { if (!drop.current?.contains(e.target as Node)) setDroppedOn(null) }
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape") { setDroppedOn(null); drop.current?.querySelector("button")?.focus() } }
    document.addEventListener("pointerdown", away); document.addEventListener("keydown", escape)
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", escape) }
  }, [dropped])
  const current = (href: string) => (href === "/" ? path === "/" : path.startsWith(href)) ? ("page" as const) : undefined
  if (/^\/(read|live|call)\//.test(path)) return null
  const recordings = RECORDINGS.map(([href, name, about]) => <Link key={href} href={href} aria-current={current(href)} onClick={() => { setDroppedOn(null); setOpenOn(null) }}><strong>{name}</strong><small>{about}</small></Link>)
  const links = (menu: boolean) => LINKS.map(([href, label]) => href !== "/recordings" ? <Link key={href} href={href} aria-current={current(href)}>{label}</Link>
    : menu ? <div key={href} className="menu-group"><span>{label}</span>{recordings}</div>
    : (
      <div key={href} className="drop-nav" ref={drop}>
        <button type="button" aria-expanded={dropped} aria-controls="recordings-menu" data-current={RECORDINGS.some(([to]) => current(to)) || undefined} onClick={() => setDroppedOn(dropped ? null : path)}>{label}<svg width="10" height="6" viewBox="0 0 10 6" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M1 1l4 4 4-4" /></svg></button>
        <div id="recordings-menu" className="drop-list" hidden={!dropped}>{recordings}</div>
      </div>
    ))
  return (
    <header className="top">
      {offer ? <p className="offer-bar"><Link href="/books">{offer}</Link></p> : null}
      <div className="top-in">
        <Link href="/" className="logo" aria-label="sunnahconsultations, home"><Logo /></Link>
        <nav className="top-links" aria-label="Main">{links(false)}</nav>
        <div className="top-side">
          <Link href="/account" className="icon-link" aria-label="Your account and books">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#691e32" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4.5 20.5c.8-4 3.6-6 7.5-6s6.700 2 7.500 6" /></svg>
          </Link>
          <Link href="/bag" className="icon-link" aria-label={count ? `Your bag, ${count} ${count === 1 ? "item" : "items"}` : "Your bag, empty"}>
            <img src="/art/bag.svg" alt="" width={24} height={24} />
            {count ? <span className="count" aria-hidden="true">{count}</span> : null}
          </Link>
          <Link href="/counselling" className="btn top-book">Book a session</Link>
          <button type="button" className="menu-btn" aria-expanded={open} aria-controls="menu" onClick={() => setOpenOn(open ? null : path)}>
            <span className="sr">{open ? "Close menu" : "Open menu"}</span><i aria-hidden="true" /><i aria-hidden="true" />
          </button>
        </div>
      </div>
      <nav id="menu" className="menu" aria-label="Menu" hidden={!open}>{links(true)}<Link href="/counselling" className="btn wide">Book a session</Link></nav>
    </header>
  )
}
