"use client"
/* eslint-disable @next/next/no-img-element */
import { mediaUrl } from "@sc/ui"
import { useEffect, useId, useRef, useState } from "react"

const PART = 10 * 1024 * 1024
export type FileKind = "image" | "pdf"
/** Sends a file in parts, because one request to a Worker can't carry 100 MB on every plan. */
export async function sendFile(kind: FileKind, file: File, onPart?: (done: number) => void): Promise<string> {
  const ask = async (url: string, init: RequestInit) => {
    const res = await fetch(url, init), json = (await res.json().catch(() => ({}))) as { key?: string; uploadId?: string; etag?: string; error?: string }
    if (!res.ok) throw new Error(json.error ?? "The upload didn’t work. Please try again.")
    return json
  }
  const json = { "content-type": "application/json" }
  const { key, uploadId } = await ask("/api/files", { method: "POST", headers: json, body: JSON.stringify({ kind, name: file.name, size: file.size }) })
  const at = `/api/files?kind=${kind}&key=${encodeURIComponent(String(key))}&upload=${encodeURIComponent(String(uploadId))}`
  const parts: { partNumber: number; etag: string }[] = []
  for (let from = 0, n = 1; from < file.size; from += PART, n++) {
    const { etag } = await ask(`${at}&part=${n}`, { method: "PUT", body: file.slice(from, from + PART) })
    parts.push({ partNumber: n, etag: String(etag) })
    onPart?.(Math.round((Math.min(from + PART, file.size) / file.size) * 100))
  }
  return String((await ask(at, { method: "PATCH", headers: json, body: JSON.stringify({ parts }) })).key)
}

export function Upload({ name, kind, title, hint, action, value, onFile }: { name: string; kind: FileKind; title: string; hint: string; action: string; value?: string | null; onFile?: (file: File | null) => void }) {
  const id = useId(), pick = useRef<HTMLInputElement>(null)
  const [key, setKey] = useState(value ?? "")
  const [file, setFile] = useState("")
  const [done, setDone] = useState<number | null>(null)
  const [error, setError] = useState("")
  const [over, setOver] = useState(false)
  useEffect(() => {
    if (done === null) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [done])
  async function take(f?: File) {
    if (!f || done !== null) return
    setError(""); setDone(0)
    try { setKey(await sendFile(kind, f, setDone)); setFile(f.name); onFile?.(f) } catch (e) { setError((e as Error).message) }
    setDone(null)
    if (pick.current) pick.current.value = ""
  }
  return (
    <div className={`drop${over ? " over" : ""}`} onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void take(e.dataTransfer.files[0]) }}>
      <input type="hidden" name={name} value={key} />
      {kind === "image" && key ? <img src={mediaUrl(key, true) ?? ""} alt="" className="drop-preview" /> : <img src="/art/upload.svg" alt="" width={24} height={24} />}
      <strong>{title}</strong>
      <span className="hint">{done !== null ? `Uploading… ${done}%` : kind === "pdf" && key ? `${file || "A file is"} uploaded` : hint}</span>
      <label htmlFor={id} className="link plain">{key ? "Replace file" : action}</label>
      <input ref={pick} id={id} type="file" className="sr" accept={kind === "image" ? "image/jpeg,image/png,image/webp" : "application/pdf"} aria-label={`${title}: ${key ? "replace file" : action}`} onChange={(e) => take(e.target.files?.[0])} />
      {key && done === null ? <button type="button" className="link plain danger" onClick={() => { setKey(""); setFile(""); onFile?.(null) }}>Remove</button> : null}
      {error ? <p className="note bad" role="alert">{error}</p> : null}
    </div>
  )
}
