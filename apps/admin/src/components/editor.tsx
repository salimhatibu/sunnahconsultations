"use client"
import { useRef, useState } from "react"
import { sendFile } from "./upload"

/** A small text editor. Whatever it produces is cleaned on the server before it is saved or sent. */
export function Editor({ name, value, labelledBy, images }: { name: string; value: string; labelledBy: string; images?: boolean }) {
  const area = useRef<HTMLDivElement>(null), file = useRef<HTMLInputElement>(null), spot = useRef<Range | null>(null)
  const [html, setHtml] = useState(value)
  const [start] = useState(value)
  const [error, setError] = useState("")
  const read = () => setHtml(area.current?.innerHTML ?? "")
  const keep = () => { const s = window.getSelection(); if (s?.rangeCount && area.current?.contains(s.anchorNode)) spot.current = s.getRangeAt(0) }
  function run(command: string, arg?: string) {
    area.current?.focus()
    const s = window.getSelection()
    if (spot.current && s) { s.removeAllRanges(); s.addRange(spot.current) }
    document.execCommand("defaultParagraphSeparator", false, "p"); document.execCommand("styleWithCSS", false, "false")
    document.execCommand(command, false, arg); keep(); read()
  }
  function link() {
    const url = window.prompt("Link address, starting with https://")
    if (!url) return
    if (!/^(https?:\/\/|mailto:|\/)/i.test(url)) return setError("Links must start with https://")
    setError("")
    if (spot.current?.collapsed) run("insertHTML", `<a href="${url.replace(/[&"<>]/g, (c) => `&#${c.charCodeAt(0)};`)}">${url.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`)}</a>`)
    else run("createLink", url)
  }
  const tool = (label: string, command: string, face?: React.ReactNode) => <button type="button" aria-label={label} onMouseDown={(e) => e.preventDefault()} onClick={() => run(command)}>{face ?? label}</button>
  return (
    <div className="editor">
      <div className="tools" role="group" aria-label="Formatting">
        <select aria-label="Text style" defaultValue="p" onChange={(e) => run("formatBlock", e.target.value)}><option value="p">Paragraph</option><option value="h2">Heading</option><option value="h3">Small heading</option><option value="blockquote">Quote</option></select>
        {tool("Bold", "bold", <b>B</b>)}{tool("Italic", "italic", <i>I</i>)}{tool("Underline", "underline")}{tool("List", "insertUnorderedList")}
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={link}>Link</button>
        {images ? <><button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => file.current?.click()}>Insert image</button><input ref={file} type="file" hidden accept="image/jpeg,image/png,image/webp" aria-label="Image to insert" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; try { setError(""); run("insertImage", `/media/${await sendFile("image", f)}`) } catch (x) { setError((x as Error).message) } }} /></> : null}
      </div>
      <div ref={area} contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true" aria-labelledby={labelledBy} onInput={read} onKeyUp={keep} onMouseUp={keep} onBlur={() => { keep(); read() }} onPaste={(e) => { e.preventDefault(); document.execCommand("insertText", false, e.clipboardData.getData("text/plain")); read() }} dangerouslySetInnerHTML={{ __html: start }} />
      <input type="hidden" name={name} value={html} />{error ? <p className="note bad" role="alert">{error}</p> : null}
    </div>
  )
}
