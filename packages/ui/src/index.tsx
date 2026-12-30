/* eslint-disable @next/next/no-img-element -- images are pre-sized files; Workers has no image optimiser bound */
import type { ComponentProps, ReactNode } from "react"

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <>
      <img src={light ? "/art/monogram-light.png" : "/art/monogram.png"} alt="" width={48} height={45} />
      <span>sunnah<em>consultations</em></span>
    </>
  )
}

/** "art:name" is artwork shipped with the site; anything else is an upload in the media bucket. */
export const mediaUrl = (key: string | null | undefined, small = false) =>
  !key ? null : key.startsWith("art:") ? `/art/${key.slice(4)}${small ? "-800" : ""}.webp` : `/media/${key}`

export function Art({ src, alt = "", sizes = "100vw", ...rest }: { src: string | null | undefined; alt?: string; sizes?: string } & Omit<ComponentProps<"img">, "src" | "alt" | "sizes">) {
  const big = mediaUrl(src)
  if (!big) return null
  return <img src={big} srcSet={src?.startsWith("art:") ? `${mediaUrl(src, true)} 800w, ${big} 1536w` : undefined} sizes={sizes} alt={alt} decoding="async" {...rest} />
}

export type CoverBook = { title: string; cover_key: string | null; cover_colour: string; cover_art: string | null }
/** An uploaded cover, or one drawn from the title, colour and artwork as in the design. */
export function Cover({ book, width }: { book: CoverBook; width?: number }) {
  return (
    <div className="cover" style={{ background: book.cover_colour, width }} aria-hidden="true">
      {book.cover_key ? <img src={mediaUrl(book.cover_key) ?? ""} alt="" /> : (
        <div className="cover-drawn">
          <b>{book.title}</b>
          {book.cover_art ? <img src={mediaUrl(book.cover_art, true) ?? ""} alt="" /> : null}
          <span>SUNNAH CONSULTATIONS</span>
        </div>
      )}
    </div>
  )
}

export function Field({ id, label, hint, error, children, ...input }: { id: string; label: string; hint?: ReactNode; error?: string; children?: ReactNode } & Omit<ComponentProps<"input">, "id">) {
  const describe = [hint ? `${id}-hint` : "", error ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children ?? <input id={id} name={input.name ?? id} className="input" aria-invalid={error ? true : undefined} aria-describedby={describe} {...input} />}
      {hint ? <span id={`${id}-hint`} className="hint">{hint}</span> : null}
      {error ? <span id={`${id}-error`} className="hint" style={{ color: "#9b1c1c" }}>{error}</span> : null}
    </div>
  )
}
