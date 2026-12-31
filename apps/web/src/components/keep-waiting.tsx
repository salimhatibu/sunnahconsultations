"use client"
import { useRouter } from "next/navigation"
import { useEffect } from "react"
/** Quietly looks again while the page is on screen. */
export function KeepWaiting({ seconds }: { seconds: number }) {
  const router = useRouter()
  useEffect(() => {
    const look = () => { if (!document.hidden) router.refresh() }
    const t = setInterval(look, seconds * 1000)
    document.addEventListener("visibilitychange", look)
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", look) }
  }, [router, seconds])
  return null
}
