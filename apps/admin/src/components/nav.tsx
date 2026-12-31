"use client"
/* eslint-disable @next/next/no-img-element */
import { Logo } from "@sc/ui"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useState } from "react"

const LINKS = [["/", "Overview"], ["/bookings", "Bookings"], ["/classes", "Live classes"], ["/recordings", "Recordings"], ["/books", "Bookshop"], ["/orders", "Orders"], ["/promotions", "Promotions"], ["/reviews", "Reviews"], ["/earnings", "Earnings"], ["/subscribers", "Subscribers"]] as const
export function Nav() {
  const path = usePathname()
  const [openOn, setOpenOn] = useState<string | null>(null)
  const open = openOn === path
  return (
    <header className="nav">
      <Link href="/" className="logo" aria-label="sunnahconsultations admin"><Logo /></Link>
      <button type="button" className="btn white nav-menu" aria-expanded={open} aria-controls="nav-links" onClick={() => setOpenOn(open ? null : path)}>Menu</button>
      <nav id="nav-links" className={open ? "open" : ""} aria-label="Admin">{LINKS.map(([href, label]) => <Link key={href} href={href} aria-current={(href === "/" ? path === "/" : path.startsWith(href)) ? "page" : undefined}>{label}</Link>)}</nav>
      {path.endsWith("/studio") ? null : <Link href="/classes/next" prefetch={false} className="btn nav-live"><img src="/art/video.svg" alt="" width={20} height={20} /><span>Start live class</span></Link>}
    </header>
  )
}
