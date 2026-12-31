import assert from "node:assert/strict"
import { after, test } from "node:test"
import * as sc from "../src/index.ts"
import { freshDb } from "./harness.ts"

const real = globalThis.fetch
let status = 200, calls = 0
globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
  if (!String(url).startsWith("https://api.resend.com/")) return real(url, init)
  calls++
  return Response.json(status === 200 ? { id: `r${calls}` } : { message: "no" }, { status })
}) as typeof fetch
after(() => { globalThis.fetch = real })

const config = { apiKey: "key", from: "a@site.test", live: true }
const mail = (to: string) => ({ to, subject: "Hello", kind: "order", content: { heading: "Hello", paragraphs: [] } })
const rows = (db: sc.D1) => sc.all<{ status: string; attempts: number }>(db, `SELECT status, attempts FROM email_log ORDER BY recipient`)
const minute = 60_000

test("while Resend is down messages wait, longer each time, and are still sent", async () => {
  const db = await freshDb()
  await sc.queueEmail(db, mail("a@x.test")); await sc.queueEmail(db, mail("b@x.test"))
  const start = Date.now()
  status = 429; calls = 0
  await sc.flushEmails(db, config, 50, start)
  assert.equal(calls, 1, "one refusal ends the run")
  let at = start
  for (let i = 0; i < 12; i++) await sc.flushEmails(db, config, 50, (at += 61 * minute))
  assert.ok((await rows(db)).every((r) => r.status === "queued"), "more than five tries is fine")
  status = 200
  await sc.flushEmails(db, config, 50, at + 61 * minute)
  assert.deepEqual((await rows(db)).map((r) => r.status), ["sent", "sent"])
})

test("a message Resend refuses is given up after five tries, spaced out", async () => {
  const db = await freshDb()
  await sc.queueEmail(db, mail("a@x.test"))
  const start = Date.now()
  status = 422; calls = 0
  await sc.flushEmails(db, config, 50, start)
  await sc.flushEmails(db, config, 50, start + 30_000)
  assert.equal(calls, 1, "not retried at once")
  for (const m of [1, 3, 7, 15]) await sc.flushEmails(db, config, 50, start + m * minute + 1000)
  assert.deepEqual(await rows(db), [{ status: "failed", attempts: 5 }])
})

test("one-click unsubscribe points at the route that accepts it", async () => {
  const db = await freshDb()
  await sc.queueEmail(db, { ...mail("a@x.test"), content: { heading: "News", paragraphs: [], unsubscribeUrl: "https://site.test/updates/unsubscribe?token=abc" } })
  const row = await sc.one<{ headers: string }>(db, `SELECT headers FROM email_log`)
  assert.equal(JSON.parse(row!.headers)["List-Unsubscribe"], "<https://site.test/api/unsubscribe?token=abc>")
})
