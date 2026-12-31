"use client"
import { bookSize, luluPackage, optionsOf, trimOf, type PrintOptions } from "@sc/shared/print.ts"
import { useEffect, useState } from "react"
import { coverNeeded } from "@/app/actions"
import { Upload } from "@/components/upload"

type Size = { width: number; height: number }
/** The page count and first page's size, read in the browser. */
async function readPdf(file: File): Promise<Size & { pages: number }> {
  const { PDFDocument } = await import("pdf-lib")
  const doc = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true, updateMetadata: false })
  return { pages: doc.getPageCount(), ...doc.getPage(0).getSize() }
}
const inches = (s: Size) => `${(s.width / 72).toFixed(2)} × ${(s.height / 72).toFixed(2)} in`
const CHOICES: [keyof PrintOptions, string, [string, string][]][] = [
  ["color", "Inside pages", [["BW", "Black and white"], ["FC", "Full colour"]]],
  ["binding", "Binding", [["PB", "Paperback"], ["CW", "Hardcover"]]],
  ["paper", "Paper", [["060UW444", "White"], ["060UC444", "Cream"]]],
  ["finish", "Cover finish", [["M", "Matte"], ["G", "Gloss"]]],
]

/** Upload the two print files; the size, page count and Lulu product are worked out from them. */
export function LuluPrint({ code, pages: saved, cover, interior }: { code: string | null; pages: number | null; cover?: string | null; interior?: string | null }) {
  const [inside, setInside] = useState({ trim: code?.split(".")[0] ?? "", pages: code ? saved : null })
  const [coverSize, setCoverSize] = useState<Size | null>(null)
  const [options, setOptions] = useState(() => optionsOf(code))
  const [want, setWant] = useState<(Size & { for: string }) | null>(null)
  const [problem, setProblem] = useState("")
  const made = inside.trim && inside.pages ? luluPackage(inside.trim, options, inside.pages) : null
  const product = made && "code" in made ? made.code : ""
  const spec = product ? `${product}:${inside.pages}` : ""
  useEffect(() => {
    if (!spec) return
    let current = true
    const [id, count] = spec.split(":")
    void coverNeeded(id, Number(count)).then((s) => { if (current) setWant(s ? { ...s, for: spec } : null) }).catch(() => {})
    return () => { current = false }
  }, [spec])
  const needed = want?.for === spec ? want : null
  const wrongCover = needed && coverSize && (Math.abs(needed.width - coverSize.width) > 4.5 || Math.abs(needed.height - coverSize.height) > 4.5)

  async function takeInside(file: File | null) {
    setProblem("")
    if (!file) return setInside({ trim: "", pages: null })
    try {
      const pdf = await readPdf(file), trim = trimOf(pdf.width, pdf.height)
      setInside({ trim: trim ?? "", pages: pdf.pages })
      if (!trim) setProblem(`These pages are ${inches(pdf)}, which isn’t a size Lulu prints. Please export them at a standard book size, such as 6 × 9 in or A5.`)
    } catch { setInside({ trim: "", pages: null }); setProblem("This PDF couldn’t be read. Please export it again, without a password.") }
  }
  async function takeCover(file: File | null) { setCoverSize(file ? await readPdf(file).catch(() => null) : null) }

  return (
    <div className="stack">
      <input type="hidden" name="trim" value={inside.trim} />
      <input type="hidden" name="print_pages" value={inside.pages ?? ""} />
      <div className="duo">
        <Upload name="lulu_interior" kind="pdf" title="Print pages" hint="PDF of the inside pages" action="Upload pages" value={interior} onFile={takeInside} />
        <Upload name="lulu_cover" kind="pdf" title="Print cover" hint="PDF of back, spine and front" action="Upload cover" value={cover} onFile={takeCover} />
      </div>
      <div role="status">
        {problem ? <p className="note bad">{problem}</p>
          : made && "error" in made ? <p className="note bad">{made.error}</p>
          : product ? <p className="note good">{bookSize(inside.trim)}, {inside.pages} pages. Ready for Lulu.</p>
          : <p className="hint">Upload the pages and the size and page count are filled in for you.</p>}
        {wrongCover ? <p className="note bad">The cover is {inches(coverSize)}, but this book needs {inches(needed)}. Lulu is likely to refuse it.</p>
          : needed ? <p className="hint">The cover should be {inches(needed)}.</p> : null}
      </div>
      <details><summary className="label">Print options</summary>
        <div className="duo" style={{ marginTop: 16 }}>{CHOICES.map(([key, label, list]) => (
          <div className="field" key={key}><label htmlFor={`lulu_${key}`}>{label}</label><select id={`lulu_${key}`} name={`lulu_${key}`} className="input" value={options[key]} onChange={(e) => setOptions({ ...options, [key]: e.target.value })}>{list.map(([v, name]) => <option key={v} value={v}>{name}</option>)}</select></div>
        ))}</div>
      </details>
    </div>
  )
}
