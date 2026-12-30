"use client"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"
/** Looks again every few seconds while a payment is being confirmed. */
export function KeepChecking() {
  const router = useRouter()
  const [n, setN] = useState(0)
  useEffect(() => {
    if (n >= 10) return
    const t = setTimeout(() => { router.refresh(); setN(n + 1) }, 3000)
    return () => clearTimeout(t)
  }, [n, router])
  return <p role="status">{n < 10 ? "This usually takes a few seconds." : "This is taking longer than usual. You can close this page. We’ll email you as soon as it’s confirmed, so please don’t pay again."}</p>
}
