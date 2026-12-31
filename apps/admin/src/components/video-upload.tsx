"use client"
import { useRouter } from "next/navigation"
import { useEffect, useId, useRef, useState } from "react"

const STATE: Record<string, string> = { uploading: "The class recording is being saved here. This can take a few minutes.", processing: "The class recording is being prepared. This can take a few minutes.", ready: "The file is ready.", error: "The class recording couldn’t be saved. Please upload a copy." }
const PART = 10 * 1024 * 1024
const WAITS = [1000, 3000, 8000, 20_000, 40_000]
const STOPPED = "The upload stopped. Please check your connection and try again."

const isAudio = (file: File) => file.type.startsWith("audio/") || /\.(mp3|m4a)$/i.test(file.name)
/** How long the recording is, and proof that a browser can play it. */
const lengthOf = (file: File) => new Promise<number>((resolve, reject) => {
  const sound = isAudio(file), v = document.createElement("video"), url = URL.createObjectURL(file)
  const end = (f: () => void) => { v.onloadedmetadata = v.onerror = null; v.removeAttribute("src"); v.load(); URL.revokeObjectURL(url); f() }
  v.preload = "metadata"
  v.onloadedmetadata = () => { const seconds = v.duration, picture = v.videoWidth; end(() => (picture || sound ? resolve(seconds) : reject(new Error("This file has no picture that a browser can show. Please export it as MP4 (H.264).")))) }
  v.onerror = () => end(() => reject(new Error(sound ? "Browsers can’t play this audio. Please export it as MP3 and try again." : "Browsers can’t play this video. Please export it as MP4 (H.264) and try again.")))
  v.src = url
})
/** One request, tried again after a dropped connection. A refusal is final. */
async function ask(url: string, init: RequestInit, signal: AbortSignal): Promise<{ key?: string; uploadId?: string; etag?: string }> {
  for (let n = 0; ; n++) {
    const res = await fetch(url, { ...init, signal, redirect: "error" }).catch(() => null)
    if (res?.ok) return res.json()
    if (signal.aborted) throw new Error("Upload stopped.")
    if (res && res.status < 500 && res.status !== 429) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Please sign in again, then upload the video.")
    if (n >= WAITS.length) throw new Error(STOPPED)
    await new Promise((r) => setTimeout(r, WAITS[n]))
  }
}
const json = (method: string, body: unknown): RequestInit => ({ method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) })

/** Sends a class video to private storage in parts. A dropped connection picks up at the part that was lost. */
export function VideoUpload({ id, state, length }: { id: string; state: string; length: number | null }) {
  const router = useRouter(), input = useId(), job = useRef<AbortController | null>(null)
  const [done, setDone] = useState<number | null>(null)
  const [error, setError] = useState("")
  useEffect(() => {
    if (done === null) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [done])
  useEffect(() => () => job.current?.abort(), [])
  async function send(file?: File) {
    if (!file || done !== null) return
    if (file.size > 5 * 1024 ** 3) return setError("That file is too large. The limit is 5 GB.")
    if (state === "ready" && !window.confirm("Replace the current file? It will come off the website until you publish again.")) return
    setError(""); setDone(0)
    const stop = (job.current = new AbortController())
    let at = ""
    try {
      const start = [...new Uint8Array(await file.slice(0, 16).arrayBuffer())]
      const { key, uploadId } = await ask("/api/video", json("POST", { id, size: file.size, start, audio: isAudio(file) }), stop.signal)
      at = `/api/video?${new URLSearchParams({ id, key: String(key), upload: String(uploadId) })}`
      const seconds = await lengthOf(file)
      const count = Math.ceil(file.size / PART), parts: { partNumber: number; etag: string }[] = []
      let next = 1
      const worker = async () => {
        while (next <= count) {
          const n = next++
          const { etag } = await ask(`${at}&part=${n}`, { method: "PUT", body: file.slice((n - 1) * PART, n * PART) }, stop.signal)
          parts.push({ partNumber: n, etag: String(etag) })
          setDone(Math.floor((parts.length / count) * 100))
        }
      }
      await Promise.all([worker(), worker(), worker()])
      await ask(at, json("PATCH", { parts: parts.sort((a, b) => a.partNumber - b.partNumber), seconds }), stop.signal)
      router.refresh()
    } catch (e) {
      stop.abort()
      if (at) void fetch(at, { method: "DELETE", keepalive: true }).catch(() => {})
      setError((e as Error).message || STOPPED)
    }
    setDone(null)
  }
  const waiting = state === "uploading" || state === "processing"
  return (
    <div className="drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void send(e.dataTransfer.files[0]) }}>
      <strong>Video or audio</strong>
      <span className="hint" role="status">{done !== null ? `Uploading… ${done}%. Keep this page open.` : STATE[state] ? `${STATE[state]}${state === "ready" && length ? ` ${Math.max(1, Math.round(length / 60))} min.` : ""}` : "MP4, WebM, MP3 or M4A  •  Up to 5 GB"}</span>
      {done !== null ? <><progress max={100} value={done} aria-label="Upload progress" /><button type="button" className="link plain danger" onClick={() => job.current?.abort()}>Stop</button></> : <><label htmlFor={input} className="link plain">{state === "none" ? "Upload file" : "Replace file"}</label><input id={input} type="file" className="sr" accept="video/mp4,video/webm,audio/mpeg,audio/mp4,.mp4,.webm,.mp3,.m4a" onChange={(e) => { void send(e.target.files?.[0]); e.target.value = "" }} /></>}
      {waiting && done === null ? <button type="button" className="link plain" onClick={() => router.refresh()}>Check again</button> : null}
      {error ? <p className="note bad" role="alert">{error}</p> : null}
    </div>
  )
}
