"use client"
import { gbp } from "@sc/shared"
import { useActionState, useState } from "react"
import { addToBag } from "@/app/bag/actions"

export function BuyBox({ bookId, digital, print, soldOut }: { bookId: string; digital: number | null; print: number | null; soldOut: boolean }) {
  const [format, setFormat] = useState<"digital" | "print">(digital !== null ? "digital" : "print")
  const [state, action, busy] = useActionState(addToBag, {})
  const options = [
    { id: "digital" as const, price: digital, title: "Read online", text: "Yours to read on this website. Downloads aren’t available." },
    { id: "print" as const, price: print, title: "Printed copy", text: "Posted to you. Delivery is added at checkout." },
  ].filter((o) => o.price !== null)
  if (!options.length) return <p className="note">{soldOut ? "The printed copy is out of stock." : "This book isn’t on sale yet."}</p>
  return (
    <form action={action} className="stack-form">
      <input type="hidden" name="book" value={bookId} />
      <fieldset className="field">
        <legend>Choose a format</legend>
        <div className="formats">{options.map((o) => (
          <label key={o.id} className="format"><input type="radio" name="format" value={o.id} checked={format === o.id} onChange={() => setFormat(o.id)} />
            <span><b>{o.title}</b><small>{o.text}</small></span><strong>{gbp(o.price as number)}</strong></label>
        ))}</div>
      </fieldset>
      {soldOut ? <p className="hint">The printed copy is out of stock.</p> : null}
      {state.error ? <p className="note bad" role="alert">{state.error}</p> : null}
      <button className="btn wide" disabled={busy}>{busy ? "Adding…" : "Add to bag   →"}</button>
    </form>
  )
}
