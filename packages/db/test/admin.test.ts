import assert from "node:assert/strict"
import { test } from "node:test"
import * as sc from "../src/index.ts"
import { fakeStripe, freshDb, site } from "./harness.ts"

const soon = (days: number) => sc.iso(Date.now() + days * 86_400_000)
const lesson = (starts_at: string | null, price = 0): sc.ClassInput => ({ title: "Divorce", summary: "", description: "", poster_key: null, starts_at, duration_min: 60, access: "open", seat_limit: null, price, email_on_publish: false, remind: true })

test("moving a class tells the people registered, once, and it can't be hidden from them", async () => {
  const db = await freshDb()
  const id = await sc.saveClass(db, null, lesson(soon(5)), "schedule", site)
  assert.equal((await sc.registerForClass(db, null, id, { name: "P", email: "p@example.com" }, site)).state, "registered")
  const moved = async () => (await sc.listEmails(db, {})).filter((e) => e.subject.startsWith("New time")).length
  const later = lesson(soon(9))
  await sc.saveClass(db, id, later, "schedule", site)
  await sc.saveClass(db, id, later, "schedule", site)
  assert.equal(await moved(), 1)
  await assert.rejects(sc.saveClass(db, id, later, "draft", site), sc.SaveError)
  await assert.rejects(sc.saveClass(db, id, lesson(soon(-1)), "schedule", site), sc.SaveError)
})

test("removing a paid person refunds them once, and earnings show it", async () => {
  const db = await freshDb(), stripe = fakeStripe()
  const id = await sc.saveClass(db, null, lesson(soon(5), 1500), "schedule", site)
  const r = await sc.registerForClass(db, stripe.api, id, { name: "P", email: "p@example.com" }, site)
  assert.ok(r.state === "pay")
  await sc.settleIntent(db, stripe.api, stripe.pay(r.clientSecret), site)
  const range = [soon(-1), soon(1)] as const
  assert.deepEqual(await sc.earnings(db, ...range).then((e) => [e.gross, e.refunds, e.net]), [1500, 0, 1500])
  const [reg] = await sc.listRegistrations(db, id)
  assert.equal(await sc.removeRegistration(db, "another-class", reg.id), false)
  assert.ok(await sc.removeRegistration(db, id, reg.id))
  assert.equal(await sc.removeRegistration(db, id, reg.id), false)
  const jobs = { stripe: stripe.api, email: sc.emailFrom({}), site }
  await sc.runJobs(db, jobs)
  await sc.runJobs(db, jobs)
  assert.deepEqual(stripe.refunds.map((x) => x.amount), [1500])
  assert.deepEqual(await sc.earnings(db, ...range).then((e) => [e.gross, e.refunds, e.net]), [1500, 1500, 0])
  assert.equal((await sc.ledger(db, ...range)).reduce((n, x) => n + x.amount, 0), 0)
})

test("nothing is published without what a customer would need", async () => {
  const db = await freshDb()
  const book = { title: "B", summary: "", description: "<p>x</p><script>y</script>", pages: 10, cover_key: null, cover_colour: "#691e32", digital_price: 900, pdf_key: null, print_price: null, print_supply: "stock", stock: 0, lulu_package_id: null, lulu_cover_key: null, lulu_interior_key: null, digital: true, print: false } as unknown as sc.BookInput
  await assert.rejects(sc.saveBook(db, null, book, true), /Upload the PDF/)
  const id = await sc.saveBook(db, null, book, false)
  assert.ok(!(await sc.getBook(db, id))?.description.includes("script"))
  await sc.saveBook(db, id, { ...book, pdf_key: "books/x.pdf" }, true)
  await sc.archive(db, "book", id, true)
  assert.equal((await sc.listBooks(db)).length, 0)
  await assert.rejects(sc.saveRecording(db, null, { title: "R", description: "", category: "", thumb_key: null, visibility: "public", class_id: null, in_library: true, chapters: [] }, true), /Upload the recording/)
})

test("a newsletter can't be edited once sending has begun", async () => {
  const db = await freshDb(), c = { subject: "S", preview: "", body_html: "<p>Hello</p>" }
  await assert.rejects(sc.saveCampaign(db, null, { ...c, body_html: "<p></p>" }, soon(1)), sc.SaveError)
  const id = await sc.saveCampaign(db, null, c, soon(1))
  await sc.run(db, `UPDATE campaign SET status = 'sending' WHERE id = ?1`, id)
  await assert.rejects(sc.saveCampaign(db, id, { ...c, subject: "Other" }, null), /already started/)
})
