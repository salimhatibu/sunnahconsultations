import assert from "node:assert/strict"
import { test } from "node:test"
import { cleanEmail, gbp, parseDuration, parseGbp, sanitizeHtml, slugify, zonedToUtc, duration, isZone } from "../src/index.ts"

test("money", () => {
  assert.equal(gbp(1200), "£12.00"); assert.equal(gbp(1200, true), "£12"); assert.equal(gbp(1250, true), "£12.50")
  assert.equal(parseGbp("£1,250.5"), 125050); assert.equal(parseGbp("19.99"), 1999); assert.equal(parseGbp("-4"), null); assert.equal(parseGbp("1.999"), null)
})
test("UK clocks", () => {
  assert.equal(zonedToUtc("2027-01-11", 1140)?.toISOString(), "2027-01-11T19:00:00.000Z")
  assert.equal(zonedToUtc("2027-07-11", 1140)?.toISOString(), "2027-07-11T18:00:00.000Z")
  assert.equal(zonedToUtc("2027-03-28", 90), null, "01:30 does not exist that night")
  assert.equal(isZone("Africa/Nairobi"), true); assert.equal(isZone("Mars/Base"), false)
})
test("text", () => {
  assert.equal(cleanEmail(" A@Example.com "), "a@example.com"); assert.equal(cleanEmail("a@b"), null); assert.equal(cleanEmail("a@b.com, c@d.com"), null)
  assert.equal(slugify("Repelling Discord & Ṭalāq!"), "repelling-discord-talaq")
  assert.equal(parseDuration("1:02:03"), 3723); assert.equal(parseDuration("04:20"), 260); assert.equal(duration(260), "04:20")
  assert.equal(sanitizeHtml(`<p style="x">a<img src=x onerror=1><a href="javascript:x">b</a></p>`), "<p>a<a>b</a></p>")
})
