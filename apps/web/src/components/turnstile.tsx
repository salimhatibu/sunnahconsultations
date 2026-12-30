"use client"
import { useEffect, useRef } from "react"

type Api = { render(el: HTMLElement, o: Record<string, unknown>): string; reset(id: string): void; remove(id: string): void }
declare global { interface Window { turnstile?: Api } }
let loading: Promise<Api> | null = null
const load = () =>
  (loading ??= new Promise<Api>((resolve, reject) => {
    const s = document.createElement("script")
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("Turnstile did not load")))
    s.onerror = () => { loading = null; reject(new Error("Turnstile did not load")) }
    document.head.appendChild(s)
  }))

/** Cloudflare's bot check. It adds its answer to the form around it. Change `turn` to ask for a fresh one after a failed try. */
export function Turnstile({ siteKey, turn }: { siteKey: string; turn?: unknown }) {
  const box = useRef<HTMLDivElement>(null)
  const id = useRef<string | null>(null)
  useEffect(() => {
    let gone = false
    load().then((api) => { if (!gone && box.current && !id.current) id.current = api.render(box.current, { sitekey: siteKey, appearance: "interaction-only", theme: "light" }) }).catch(() => {})
    return () => { gone = true; if (id.current) window.turnstile?.remove(id.current); id.current = null }
  }, [siteKey])
  useEffect(() => { if (turn && id.current) window.turnstile?.reset(id.current) }, [turn])
  return <div ref={box} className="turnstile" />
}
