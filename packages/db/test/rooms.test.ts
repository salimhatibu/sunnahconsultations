import assert from "node:assert/strict"
import { test } from "node:test"
import { askQuestion, sendStarted, checkPrintLink, clearPrintJob, endClass, importRecordings, joinClass, LuluRefusal, mayWatch, one, printLink, recordingBySlug, run, sendToLulu, startClass, startClassRecording, stopClassRecording, syncPrintJob, type D1, type Lulu, type LuluJob, type Realtime, type Recording, type Bucket } from "../src/index.ts"
import { freshDb, site } from "./harness.ts"

const at = "2027-01-01T00:00:00.000Z"
function fakeRooms() {
  const log: string[] = []
  const rt: Realtime = {
    createMeeting: async () => `m${log.push("meeting")}`, addParticipant: async (m, p) => { log.push(`join:${p.role}`); return `token-${m}-${p.id}` },
    endSession: async () => void log.push("end"), startRecording: async () => { log.push("record"); return "r1" }, stopRecording: async () => void log.push("stop"),
    getRecording: async (id) => ({ id, status: "UPLOADED", download_url: "https://files.test/a.mp4" }),
  }
  return { rt, log }
}
async function classWithTicket(db: D1) {
  await run(db, `INSERT INTO live_class (id, slug, title, status, starts_at, created_at, updated_at) VALUES ('c1','c','Class','scheduled',?1,?1,?1)`, at)
  await run(db, `INSERT INTO class_registration (id, class_id, name, email, status, join_token, created_at) VALUES ('r1','c1','A','a@x.test','registered','tick',?1)`, at)
}

test("a class: wait, start, join, ask, record once, end", async () => {
  const db = await freshDb(), { rt, log } = fakeRooms()
  await classWithTicket(db)
  assert.equal((await joinClass(db, rt, "tick"))?.status, "waiting")
  assert.equal(await askQuestion(db, "tick", "Early?"), false)
  assert.ok(await startClass(db, rt, "c1", "Teacher"))
  await startClass(db, rt, "c1", "Teacher")
  assert.equal(log.filter((x) => x === "meeting").length, 1)
  assert.ok((await joinClass(db, rt, "tick"))?.authToken)
  assert.equal(await joinClass(db, rt, "wrong"), null)
  assert.equal(await askQuestion(db, "tick", "Now?"), true)
  assert.deepEqual((await Promise.all([startClassRecording(db, rt, "c1"), startClassRecording(db, rt, "c1")])).sort(), [false, true])
  assert.equal(await endClass(db, rt, "c1"), true)
  assert.ok(log.includes("stop") && log.includes("end"))
  assert.equal((await joinClass(db, rt, "tick"))?.authToken, undefined)
  await run(db, `UPDATE class_registration SET status = 'cancelled'`)
  assert.equal(await joinClass(db, rt, "tick"), null)
})

test("a cloud recording becomes one draft that only attendees can watch", async () => {
  const db = await freshDb(), { rt } = fakeRooms()
  await classWithTicket(db)
  await startClass(db, rt, "c1", "Teacher")
  await startClassRecording(db, rt, "c1")
  await stopClassRecording(db, rt, "c1")
  const mp4 = new Uint8Array([0, 0, 0, 24, ...new TextEncoder().encode("ftypisom"), 0, 0, 0, 0]), files = new Map<string, Uint8Array>()
  let copies = 0
  const bucket = { put: async (k: string, b: ReadableStream) => { copies++; files.set(k, new Uint8Array(await new Response(b).arrayBuffer())) }, get: async (k: string) => new Response(files.get(k)), delete: async (k: string) => void files.delete(k) } as unknown as Bucket
  const broken = (async () => new Response("gone", { status: 500 })) as typeof fetch, good = (async () => new Response(mp4)) as typeof fetch
  await assert.rejects(importRecordings(db, rt, bucket, broken))
  await Promise.all([importRecordings(db, rt, bucket, good), importRecordings(db, rt, bucket, good)])
  await importRecordings(db, rt, bucket, good)
  assert.deepEqual([copies, files.size], [1, 1])
  const r = (await one<Recording>(db, `SELECT * FROM recording`)) as Recording
  assert.equal(r.status, "draft")
  assert.equal(await recordingBySlug(db, r.slug), null)
  assert.equal(await mayWatch(db, r, {}), false)
  assert.equal(await mayWatch(db, r, { ticket: "tick" }), true)
  assert.equal(await mayWatch(db, r, { email: "a@x.test" }), true)
  assert.equal(await mayWatch(db, r, { email: "b@x.test" }), false)
})

test("a recording that can't be fetched doesn't hold up the others, and is given up after eight days", async () => {
  const db = await freshDb(), { rt } = fakeRooms()
  await classWithTicket(db)
  const day = 86_400_000, now = Date.now()
  for (const [id, age] of [["old", 9], ["bad1", 3], ["bad2", 2], ["good", 1]] as const) {
    await run(db, `INSERT INTO recording (id, slug, title, class_id, rtk_id, video_status, created_at, updated_at) VALUES (?1,?1,?1,'c1',?1,'processing',?2,?2)`, id, new Date(now - age * day).toISOString())
  }
  const mp4 = new Uint8Array([0, 0, 0, 24, ...new TextEncoder().encode("ftypisom"), 0, 0, 0, 0]), files = new Map<string, Uint8Array>()
  const bucket = { put: async (k: string, b: ReadableStream) => void files.set(k, new Uint8Array(await new Response(b).arrayBuffer())), get: async (k: string) => new Response(files.get(k)), delete: async (k: string) => void files.delete(k) } as unknown as Bucket
  const rooms: Realtime = { ...rt, getRecording: async (id) => { if (id !== "good") throw new Error("not found"); return { id, status: "UPLOADED", download_url: "https://files.test/good.mp4" } } }
  await assert.rejects(importRecordings(db, rooms, bucket, (async () => new Response(mp4)) as typeof fetch, now), /not found/)
  const status = async (id: string) => (await one<{ video_status: string }>(db, `SELECT video_status FROM recording WHERE id = ?1`, id))?.video_status
  assert.deepEqual(await Promise.all(["old", "bad1", "bad2", "good"].map(status)), ["error", "processing", "processing", "ready"])
})

test("an order is printed once, and never twice after a lost connection", async () => {
  const db = await freshDb()
  await db.batch([
    db.prepare(`INSERT INTO customer VALUES ('u1','a@x.test','A','x',NULL,?1)`).bind(at),
    db.prepare(`INSERT INTO payment (id, purpose, ref_id, email, amount, status, created_at) VALUES ('p1','books','cart','a@x.test',2000,'succeeded',?1)`).bind(at),
    db.prepare(`INSERT INTO book (id, slug, title, pages, print_enabled, print_supply, lulu_package_id, lulu_cover_key, lulu_interior_key, created_at, updated_at) VALUES ('b1','b','Book',84,1,'lulu','PKG','c.pdf','i.pdf',?1,?1)`).bind(at),
    db.prepare(`INSERT INTO customer_order (id, number, payment_id, customer_id, email, name, subtotal, shipping, total, fulfilment, address, created_at) VALUES ('o1',1001,'p1','u1','a@x.test','A',2000,0,2000,'unfulfilled',?2,?1)`).bind(at, JSON.stringify({ name: "A", line1: "1 St", line2: "", city: "Leeds", region: "", postcode: "LS1 1AA", country: "GB", phone: "0700" })),
    db.prepare(`INSERT INTO order_item (order_id, book_id, format, title, unit_price, quantity, supply) VALUES ('o1','b1','print','Book',2000,1,'lulu')`),
  ])
  let mode: "refuse" | "drop" | "ok" = "refuse", made = 0, status = "CREATED"
  const job = (): LuluJob => ({ id: 7, status: { name: status }, line_items: [{ title: "Book", tracking_id: "TRK" }] })
  const lulu: Lulu = {
    cost: async () => ({ total: "5.00", currency: "GBP" }), coverSize: async () => ({ width: 900, height: 666 }), getJob: async () => job(),
    createJob: async () => { if (mode === "refuse") throw new LuluRefusal("bad file"); made++; if (mode === "drop") throw new Error("timeout"); return job() },
  }
  const links = { site, secret: "s" }
  await assert.rejects(sendToLulu(db, lulu, "o1", "admin", links), LuluRefusal)
  mode = "drop"
  await assert.rejects(sendToLulu(db, lulu, "o1", "admin", links), /timeout/)
  mode = "ok"
  await assert.rejects(sendToLulu(db, lulu, "o1", "admin", links), /already been sent/)
  assert.equal(made, 1)
  assert.equal(await clearPrintJob(db, "o1"), true)
  await sendToLulu(db, lulu, "o1", "admin", links)
  assert.equal(await clearPrintJob(db, "o1"), false)
  status = "SHIPPED"
  await syncPrintJob(db, lulu, 7, site)
  await syncPrintJob(db, lulu, 7, site)
  assert.equal((await one<{ fulfilment: string }>(db, `SELECT fulfilment FROM customer_order`))?.fulfilment, "shipped")
  assert.equal((await one<{ n: number }>(db, `SELECT COUNT(*) AS n FROM email_log`))?.n, 1)
})

test("print links open one file, for a week", async () => {
  const u = new URL(await printLink("https://site.test", "key", "b1", "cover", 0))
  const check = (secret: string, book: string, part: string, now: number) => checkPrintLink(secret, book, part, Number(u.searchParams.get("until")), u.searchParams.get("sig") ?? "", now)
  assert.equal(await check("key", "b1", "cover", 1000), true)
  assert.equal(await check("key", "b1", "interior", 1000), false)
  assert.equal(await check("key", "b2", "cover", 1000), false)
  assert.equal(await check("other", "b1", "cover", 1000), false)
  assert.equal(await check("key", "b1", "cover", 8 * 86_400_000), false)
})

test("everyone registered hears once that the class is live", async () => {
  const db = await freshDb(), { rt } = fakeRooms()
  await classWithTicket(db)
  const site = { url: "https://x.test", adminUrl: "https://a.x.test", contactEmail: "c@x.test" } as unknown as Parameters<typeof sendStarted>[1]
  assert.equal(await sendStarted(db, site), 0)
  await startClass(db, rt, "c1", "Teacher")
  assert.equal(await sendStarted(db, site), 1)
  assert.equal(await sendStarted(db, site), 0)
})
