"use client"
/* eslint-disable @next/next/no-img-element */
import { Logo } from "@sc/ui"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useState } from "react"

const LINKS = [["/", "Home"], ["/classes", "Live classes"], ["/recordings", "Recordings"], ["/books", "Bookshop"], ["/about", "About"]] as const

export function Header({ count }: { count: number }) {
  const path = usePathname()
  // The menu belongs to the page it was opened on, so moving to another page closes it.
  const [openOn, setOpenOn] = useState<string | null>(null)
  const open = openOn === path
  const current = (href: string) => (href === "/" ? path === "/" : path.startsWith(href)) ? ("page" as const) : undefined
  if (/^\/(read|live|call)\//.test(path)) return null
  const links = LINKS.map(([href, label]) => <Link key={href} href={href} aria-current={current(href)}>{label}</Link>)
  return (
    <header className="top">
      <div className="top-in">
        <Link href="/" className="logo" aria-label="Sunnah Consultations, home"><Logo /></Link>
        <nav className="top-links" aria-label="Main">{links}</nav>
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
      <nav id="menu" className="menu" aria-label="Menu" hidden={!open}>{links}<Link href="/counselling" className="btn wide">Book a session</Link></nav>
    </header>
  )
}
