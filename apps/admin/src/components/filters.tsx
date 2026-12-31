"use client"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useRef } from "react"

/** Search and drop-down filters kept in the address, so a view can be bookmarked and the back button works. */
export function Filters({ search = "", bare, selects }: { search?: string; bare?: boolean; selects: { name: string; label: string; options: [string, string][] }[] }) {
  const router = useRouter(), path = usePathname(), now = useSearchParams()
  const form = useRef<HTMLFormElement>(null), timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  function apply() {
    if (timer.current) clearTimeout(timer.current)
    if (!form.current) return
    const q = new URLSearchParams([...new FormData(form.current)].filter(([, v]) => v).map(([k, v]) => [k, String(v)]))
    router.replace(q.size ? `${path}?${q}` : path, { scroll: false })
  }
  return (
    <form ref={form} className="filters" role="search" onSubmit={(e) => { e.preventDefault(); apply() }}>
      {bare ? null : <input type="search" name="q" className="input search" placeholder={search} aria-label={search} defaultValue={now.get("q") ?? ""} onChange={() => { if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(apply, 350) }} />}
      {selects.map((s) => <select key={s.name} name={s.name} className="input pick" aria-label={s.label} defaultValue={now.get(s.name) ?? s.options[0][0]} onChange={apply}>{s.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>)}
    </form>
  )
}
