/* eslint-disable @next/next/no-img-element */
import { listAllReviews } from "@sc/db"
import { mediaUrl } from "@sc/ui"
import { ActionForm } from "@sc/ui/form"
import { Head } from "@/components/ui"
import { db } from "@/lib/server"
import { reviewAction } from "../actions"

export const metadata = { title: "Reviews" }
const LABEL = { pending: "Waiting for you", approved: "On the website", rejected: "Hidden" }
export default async function Reviews() {
  const rows = await listAllReviews(await db())
  const waiting = rows.filter((r) => r.status === "pending").length
  return (
    <>
      <Head title="Reviews" sub={waiting ? `${waiting} waiting for your approval.` : "Readers’ reviews of your books. Nothing shows until you approve it."} />
      <div className="work">{rows.length ? rows.map((r) => (
        <ActionForm key={r.id} action={reviewAction} className="plainbox">
          <input type="hidden" name="id" value={r.id} />
          <div className="between"><strong>{r.book_title}</strong><span className="label">{LABEL[r.status]}</span></div>
          <p><span aria-label={`${r.rating} out of 5`}>{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)}</span> {r.title}</p>
          <p style={{ whiteSpace: "pre-line" }}>{r.body}</p>
          {r.photo_key ? <img src={mediaUrl(r.photo_key) ?? ""} alt={`Photo from ${r.author_name}`} style={{ maxWidth: 200, height: "auto" }} /> : null}
          <p className="hint">{r.author_name}  •  {r.email}  •  {r.created_at.slice(0, 10)}</p>
          <div className="row">
            {r.status !== "approved" ? <button className="btn small" name="do" value="approve">Approve</button> : null}
            {r.status !== "rejected" ? <button className="btn white small" name="do" value="reject">Hide</button> : null}
            <button className="link plain danger" name="do" value="delete" data-confirm="Delete this review?">Delete</button>
          </div>
        </ActionForm>
      )) : <p>No reviews yet.</p>}</div>
    </>
  )
}
