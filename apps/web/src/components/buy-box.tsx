"use client"
import { gbp } from "@sc/shared"
import Link from "next/link"
import { useActionState, useState } from "react"
import { addToBag } from "@/app/bag/actions"

export function BuyBox({ bookId, slug, digital: listed, print, soldOut }: { bookId: string; slug: string; digital: number | null; print: number | null; soldOut: boolean }) {
  // A free online book is opened, not bought.
  const free = listed === 0, digital = free ? null : listed
  const [format, setFormat] = useState<"digital" | "print">(digital !== null ? "digital" : "print")
  const [state, action, busy] = useActionState(addToBag, {})
  const options = [
    { id: "digital" as const, price: digital, title: "Read online", text: "Yours to read on this website. Downloads aren’t available." },
    { id: "print" as const, price: print, title: "Printed copy", text: "Posted to you. Delivery is added at checkout." },
  ].filter((o) => o.price !== null)
  const open = free ? <p className="row"><Link href={`/read/${slug}`} className="btn">{"Read free   →"}</Link><span className="hint">Sign in or create a free account to read.</span></p> : null
  if (!options.length) return open ?? <p className="note">{soldOut ? "The printed copy is out of stock." : "This book isn’t on sale yet."}</p>
  return (
    <>
    {open}
    <form action={action} className="stack-form">
      <input type="hidden" name="book" value={bookId} />
      <fieldset className="field">
        <legend>Choose a format</legend>
        <div className="formats">{options.map((o) => (
          <label key={o.id} className="format"><input type="radio" name="format" value={o.id} checked={format === o.id} onChange={() => setFormat(o.id)} />
            <span><b>{o.title}</b><small>{o.text}</small></span><strong>{o.price === 0 ? "Free" : gbp(o.price as number)}</strong></label>
        ))}</div>
      </fieldset>
      {soldOut ? <p className="hint">The printed copy is out of stock.</p> : null}
      {state.error ? <p className="note bad" role="alert">{state.error}</p> : null}
      <button className="btn wide" disabled={busy}>{busy ? "Adding…" : "Add to bag   →"}</button>
    </form>
    </>
  )
}
