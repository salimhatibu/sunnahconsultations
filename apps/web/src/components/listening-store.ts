/** Where a listener stopped, and what they have finished. Kept in this browser; private windows may refuse. */
export const clock = (s: number) => {
  const t = Math.max(0, Math.floor(s)), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60)
  return `${h ? `${h}:${String(m).padStart(2, "0")}` : m}:${String(t % 60).padStart(2, "0")}`
}
export const readNumber = (key: string) => { try { return Number(localStorage.getItem(key)) || 0 } catch { return 0 } }
export const store = (key: string, value: number | boolean | null) => {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, String(value))
    window.dispatchEvent(new Event("listened"))
  } catch { /* nothing is remembered */ }
}
