"use client"
import { useRouter } from "next/navigation"
import { useEffect, useId, useRef, useState } from "react"
import type { Upload as Tus } from "tus-js-client"

const STATE: Record<string, string> = { uploading: "The last upload didn’t finish, or is still arriving.", processing: "Cloudflare is preparing the video. This can take a few minutes.", ready: "The video is ready.", error: "Cloudflare couldn’t read this video. Please upload it again." }
/** Sends a video straight to Cloudflare Stream in parts. A dropped connection picks up where it left off. */
export function VideoUpload({ id, state, length }: { id: string; state: string; length: number | null }) {
  const router = useRouter(), input = useId(), job = useRef<Tus | null>(null)
  const [done, setDone] = useState<number | null>(null)
  const [error, setError] = useState("")
  useEffect(() => {
    if (done === null) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [done])
  useEffect(() => () => { void job.current?.abort() }, [])
  async function send(file?: File) {
    if (!file || done !== null) return
    if (file.size > 5 * 1024 ** 3) return setError("That file is too large. The limit is 5 GB.")
    if (state === "ready" && !window.confirm("Replace the current video? It will come off the website until you publish again.")) return
    setError(""); setDone(0)
    try {
      const res = await fetch("/api/video", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, size: file.size, name: file.name }) })
      const json = (await res.json()) as { uploadUrl?: string; error?: string }
      if (!json.uploadUrl) throw new Error(json.error)
      const { Upload } = await import("tus-js-client")
      await new Promise<void>((resolve, reject) => {
        // Parts must be a multiple of 256 KiB and at least 5 MiB.
        job.current = new Upload(file, { uploadUrl: json.uploadUrl, chunkSize: 50 * 1024 * 1024, retryDelays: [0, 2000, 5000, 10_000, 20_000, 40_000], onProgress: (sent, total) => setDone(Math.floor((sent / total) * 100)), onSuccess: () => resolve(), onError: () => reject(new Error("The upload stopped. Please check your connection and try again.")) })
        job.current.start()
      })
      router.refresh()
    } catch (e) { setError((e as Error).message || "The upload didn’t start. Please try again.") }
    setDone(null)
  }
  return (
    <div className="drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void send(e.dataTransfer.files[0]) }}>
      <strong>Class video</strong>
      <span className="hint" role="status">{done !== null ? `Uploading… ${done}%. Keep this page open.` : STATE[state] ? `${STATE[state]}${state === "ready" && length ? ` ${Math.round(length / 60)} minutes.` : ""}` : "MP4 or MOV  •  Up to 5 GB"}</span>
      {done !== null ? <progress max={100} value={done} aria-label="Upload progress" /> : <><label htmlFor={input} className="link plain">{state === "none" ? "Upload video" : "Replace video"}</label><input id={input} type="file" className="sr" accept="video/mp4,video/quicktime,.mp4,.mov" onChange={(e) => { void send(e.target.files?.[0]); e.target.value = "" }} /></>}
      {["uploading", "processing"].includes(state) && done === null ? <button className="link plain" name="mode" value="refresh">Check again</button> : null}
      {error ? <p className="note bad" role="alert">{error}</p> : null}
    </div>
  )
}
