"use client"
import { Field } from "@sc/ui"
import { useActionState, useState, type ChangeEvent } from "react"
import { submitReview } from "@/app/books/actions"

/** Phone photos are several MB, so they are made smaller before they are sent. Redrawing also drops the location a phone records. */
async function shrink(e: ChangeEvent<HTMLInputElement>) {
  const input = e.currentTarget, file = input.files?.[0]
  if (!file) return
  try {
    const picture = await createImageBitmap(file)
    const scale = Math.min(1, 1280 / Math.max(picture.width, picture.height))
    const canvas = document.createElement("canvas")
    canvas.width = Math.round(picture.width * scale); canvas.height = Math.round(picture.height * scale)
    canvas.getContext("2d")?.drawImage(picture, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.8))
    if (!blob) return
    const pick = new DataTransfer()
    pick.items.add(new File([blob], "photo.jpg", { type: "image/jpeg" }))
    input.files = pick.files
  } catch { input.value = "" }
}

export function ReviewForm({ slug }: { slug: string }) {
  const [state, action, busy] = useActionState(submitReview, {})
  const [open, setOpen] = useState(false)
  const [rating, setRating] = useState(0)
  const [form, setForm] = useState({ title: "", body: "" })
  if (state.ok) return <p className="note good" role="status">{state.message}</p>
  if (!open) return <p><button type="button" className="btn white" onClick={() => setOpen(true)}>Write a review</button></p>
  return (
    <form action={action} className="stack-form review-form">
      <input type="hidden" name="slug" value={slug} />
      <fieldset className="field star-input"><legend>Your rating</legend>{[1, 2, 3, 4, 5].map((n) => (
        <label key={n} className={rating >= n ? "on" : ""}><input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} required /><span aria-hidden="true">★</span><span className="sr">{n} {n === 1 ? "star" : "stars"}</span></label>
      ))}</fieldset>
      <Field id="title" label="Headline (optional)" maxLength={120} value={form.title} onChange={(e) => setForm({ ...form, title: e.currentTarget.value })} />
      <div className="field"><label htmlFor="body">Your review</label><textarea id="body" name="body" className="input" rows={5} minLength={10} maxLength={4000} required value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} /></div>
      <div className="field"><label htmlFor="photo">Photo of your copy (optional)</label><input id="photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={shrink} /></div>
      {state.error ? <p className="note bad" role="alert">{state.error}</p> : null}
      <div className="row"><button className="btn" disabled={busy}>{busy ? "Posting…" : "Post review"}</button><button type="button" className="link plain" onClick={() => setOpen(false)}>Cancel</button></div>
    </form>
  )
}
