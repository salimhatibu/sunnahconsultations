"use client"
import Link from "next/link"
import { useCallback, useSyncExternalStore } from "react"
import { readNumber, store } from "./listening-store"

export type Episode = { id: string; href: string; number: number; title: string; about: string; duration: number; download?: string }

const subscribe = (change: () => void) => {
  window.addEventListener("storage", change); window.addEventListener("listened", change)
  return () => { window.removeEventListener("storage", change); window.removeEventListener("listened", change) }
}
const isDone = (id: string) => { try { return localStorage.getItem(`done:${id}`) === "true" } catch { return false } }

export function SeriesEpisodes({ episodes }: { episodes: Episode[] }) {
  // For each episode, how much has been heard: 1 once finished or ticked.
  const snapshot = useCallback(() => episodes.map((e) => isDone(e.id) ? 1 : Math.min(0.999, e.duration ? readNumber(`pos:${e.id}`) / (readNumber(`duration:${e.id}`) || e.duration) : 0).toFixed(3)).join(","), [episodes])
  const heard = useSyncExternalStore(subscribe, snapshot, () => "").split(",").map(Number)
  const percent = Math.floor((100 * heard.reduce((n, x) => n + (x || 0), 0)) / episodes.length)
  return (
    <>
      <div className="series-progress">
        <p><span>Series progress</span><span>{percent}%</span></p>
        <progress value={percent} max={100} aria-label="Series progress" />
        <small>Progress is saved on this device.</small>
      </div>
      <ol className="episodes">
        {episodes.map((e, i) => (
          <li key={e.id}>
            <input type="checkbox" checked={heard[i] === 1} aria-label={`Mark episode ${e.number} complete`} onChange={(x) => store(`done:${e.id}`, x.target.checked ? true : null)} />
            <Link href={e.href}><span className="meta">Episode {e.number}</span><strong dir="auto">{e.title}</strong>{e.about ? <span className="meta">{e.about}</span> : null}</Link>
            {e.download ? <a className="link plain" href={e.download} download aria-label={`Download episode ${e.number}`}>Download</a> : null}
          </li>
        ))}
      </ol>
    </>
  )
}
