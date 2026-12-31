"use client"
import { usePathname, useSearchParams } from "next/navigation"
import { Suspense, useEffect, useLayoutEffect } from "react"

// Arruhayn's motion, for Duroos: a stroke of ink carries one page into the next, and what is further
// down fades in as it is scrolled to. duroos-motion.css draws both. For people who prefer reduced
// motion, and without JavaScript, pages simply change.

const REVEALED = ".duroos-section > h2, .series-card, .lesson-list li, .episodes li, .room-about"

function Motion() {
  const pathname = usePathname()
  const search = useSearchParams().toString()

  // Which way the ink crosses: back up to the page above, sideways between episodes, otherwise down.
  useEffect(() => {
    const note = (e: MouseEvent) => {
      const link = (e.target as HTMLElement).closest?.("a[href]") as HTMLAnchorElement | null
      if (link) document.documentElement.dataset.ink = link.dataset.ink ?? (link.classList.contains("back") ? "up" : "down")
    }
    document.addEventListener("click", note, true)
    return () => document.removeEventListener("click", note, true)
  }, [])

  // Only what is still below the screen is hidden, so nothing on show flickers.
  useLayoutEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const observer = new IntersectionObserver((entries) => {
      let together = 0
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue
        ;(target as HTMLElement).style.setProperty("--after", `${Math.min(together++, 3) * 0.08}s`)
        target.setAttribute("data-shown", "")
        observer.unobserve(target)
      }
    }, { rootMargin: "1000000px 0px -8% 0px", threshold: 0.08 })
    for (const el of document.querySelectorAll<HTMLElement>(REVEALED)) {
      if (el.hasAttribute("data-shown") || el.getBoundingClientRect().top <= innerHeight) continue
      el.setAttribute("data-hidden", "")
      observer.observe(el)
    }
    return () => observer.disconnect()
  }, [pathname, search])

  return null
}

export function DuroosMotion() {
  return <Suspense><Motion /></Suspense>
}
