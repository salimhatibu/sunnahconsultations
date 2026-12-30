import type { BookRow } from "@sc/db"
import { Field } from "@sc/ui"
import { ActionForm } from "@sc/ui/form"
import Link from "next/link"
import { Editor } from "@/components/editor"
import { Head } from "@/components/ui"
import { Upload } from "@/components/upload"
import { bookAction } from "../actions"

const pounds = (p: number | null | undefined) => (p ? (p / 100).toFixed(2) : "")
export function BookForm({ b, saved }: { b?: BookRow; saved?: boolean }) {
  return (
    <>
      <Head title={b ? "Edit book" : "Add book"} sub="Prepare a book for sale in the bookshop."><Link href="/books" className="quiet">Cancel</Link><button form="book" className="btn white" name="mode" value="draft" data-confirm={b?.status === "published" ? "Take this book off the website?" : undefined}>{b?.status === "published" ? "Unpublish" : "Save draft"}</button></Head>
      <div className="work">{saved ? <p className="note good" role="status">Saved.</p> : null}
        <ActionForm id="book" action={bookAction} className="split form"><input type="hidden" name="id" value={b?.id ?? ""} />
          <div className="stack"><h2>Book details</h2>
            <Field id="title" label="Book title" maxLength={120} required defaultValue={b?.title} />
            <Field id="summary" label="Short summary" maxLength={240} defaultValue={b?.summary} hint="Shown on the bookshop page." />
            <div className="field"><span className="label" id="description-label">Description</span><Editor name="description" labelledBy="description-label" value={b?.description ?? ""} /></div>
            <Field id="pages" label="Pages" type="number" min={1} max={5000} defaultValue={b?.pages ?? ""} />
            <fieldset className="plainbox"><legend className="sr">Read online</legend><label className="check"><input type="checkbox" name="digital" defaultChecked={b ? Boolean(b.digital_enabled) : true} /><strong>Sell to read online</strong></label>
              <Field id="digital_price" label="Price (GBP)" inputMode="decimal" placeholder="10.00" defaultValue={pounds(b?.digital_price)} />
              <Upload name="pdf" kind="pdf" title="Digital book" hint="PDF only  •  Up to 100 MB" action="Upload PDF" value={b?.pdf_key} /><p className="hint">Readers open this on the website. It can’t be downloaded.</p></fieldset>
            <fieldset className="plainbox"><legend className="sr">Printed copy</legend><label className="check"><input type="checkbox" name="print" defaultChecked={Boolean(b?.print_enabled)} /><strong>Sell a printed copy</strong></label>
              <div className="three"><Field id="print_price" label="Price (GBP)" inputMode="decimal" placeholder="18.00" defaultValue={pounds(b?.print_price)} /><div className="field"><label htmlFor="supply">Sent by</label><select id="supply" name="supply" className="input" defaultValue={b?.print_supply ?? "stock"}><option value="stock">You, from stock</option><option value="lulu">Lulu, printed to order</option></select></div><Field id="stock" label="Copies in stock" type="number" min={0} defaultValue={b?.stock ?? 0} /></div>
              <details open={b?.print_supply === "lulu"}><summary className="label">Lulu printing details</summary><div className="stack" style={{ marginTop: 16 }}><Field id="package" label="Lulu package code" maxLength={60} placeholder="0600X0900.BW.STD.PB.060UW444.MXX" defaultValue={b?.lulu_package_id ?? ""} hint="Copy this from Lulu’s pricing calculator. It sets the size, paper and binding." /><div className="duo"><Upload name="lulu_cover" kind="pdf" title="Print cover" hint="PDF, sized by Lulu’s template" action="Upload cover" value={b?.lulu_cover_key} /><Upload name="lulu_interior" kind="pdf" title="Print pages" hint="PDF of the inside pages" action="Upload pages" value={b?.lulu_interior_key} /></div></div></details></fieldset>
          </div>
          <div className="box"><h2>Book cover</h2>
            <Upload name="cover" kind="image" title="Cover artwork" hint="JPG or PNG  •  Portrait" action="Upload cover image" value={b?.cover_key} />
            <div className="field"><label htmlFor="colour">Cover colour</label><input id="colour" name="colour" type="color" className="input" style={{ height: 52, padding: 6 }} defaultValue={b?.cover_colour ?? "#691e32"} /><span className="hint">Used when there is no cover artwork.</span></div>
            <p className="hint">After paying, buyers are emailed a link to read the book online.</p>
            <button className="btn wide" name="mode" value="publish">{b?.status === "published" ? "Save changes" : "Publish book"}</button>
            {b ? <button className="link plain danger" name="mode" value={b.archived_at ? "restore" : "archive"}>{b.archived_at ? "Move back to drafts" : "Archive this book"}</button> : null}
          </div>
        </ActionForm>
      </div>
    </>
  )
}
