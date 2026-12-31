/* eslint-disable @next/next/no-img-element */
import { myReview, reviewsFor, type Customer } from "@sc/db"
import { mediaUrl } from "@sc/ui"
import Link from "next/link"
import { db } from "@/lib/server"
import { ReviewForm } from "./review-form"
import { Stars } from "./stars"

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" })

/** Approved reviews of a book, the spread of ratings, and the way to add one. */
export async function Reviews({ bookId, slug, me }: { bookId: string; slug: string; me: Customer | null }) {
  const d = await db()
  const list = await reviewsFor(d, bookId), mine = me ? await myReview(d, bookId, me.id) : null
  const average = list.length ? list.reduce((n, r) => n + r.rating, 0) / list.length : 0
  return (
    <section className="reviews" id="reviews" aria-labelledby="reviews-title">
      <h2 id="reviews-title">Reviews</h2>
      {list.length ? (
        <div className="review-summary">
          <p className="review-average"><strong>{average.toFixed(1)}</strong><Stars value={average} count={list.length} /></p>
          <ul className="plain">{[5, 4, 3, 2, 1].map((star) => { const n = list.filter((r) => r.rating === star).length; return <li key={star}><span>{star}★</span><meter min={0} max={list.length} value={n} aria-label={`${n} of ${list.length} gave ${star} stars`} /><span>{n}</span></li> })}</ul>
        </div>
      ) : <p className="soft">No reviews yet.</p>}
      {mine ? (mine.status === "pending" ? <p className="note good" role="status">Thank you. Your review will appear once it has been approved.</p> : null)
        : me ? <ReviewForm slug={slug} />
        : <p><Link href={`/account/sign-in?next=/books/${slug}`} className="btn white">Sign in to write a review</Link></p>}
      <ul className="plain review-list">{list.map((r) => (
        <li key={r.id}>
          <p><Stars value={r.rating} /> {r.title ? <strong>{r.title}</strong> : null}</p>
          <p className="meta soft">{r.author_name}  •  {day.format(new Date(r.created_at))}{r.verified ? "  •  Verified purchase" : ""}</p>
          <p className="review-body">{r.body}</p>
          {r.photo_key ? <img src={mediaUrl(r.photo_key) ?? ""} alt={`Photo from ${r.author_name}`} loading="lazy" /> : null}
        </li>
      ))}</ul>
    </section>
  )
}
