import assert from "node:assert/strict"
import { test } from "node:test"
import { luluPackage, optionsOf, PRINT_DEFAULTS, trimOf } from "@sc/shared/print.ts"

test("a print file's size and length are enough to choose the Lulu book", () => {
  assert.equal(trimOf(432, 648), "0600X0900")
  assert.equal(trimOf(450, 666), "0600X0900", "with bleed")
  assert.equal(trimOf(419.5, 595.3), "0583X0827")
  assert.equal(trimOf(612, 792), "0850X1100")
  assert.equal(trimOf(300, 300), null)
  assert.deepEqual(luluPackage("0600X0900", PRINT_DEFAULTS, 200), { code: "0600X0900.BW.STD.PB.060UW444.MXX" })
  assert.deepEqual(luluPackage("0600X0900", PRINT_DEFAULTS, 20), { code: "0600X0900.BW.STD.SS.060UW444.MXX" })
  assert.deepEqual(luluPackage("0600X0900", { color: "FC", binding: "CW", paper: "060UC444", finish: "G" }, 100), { code: "0600X0900.FC.STD.CW.080CW444.GXX" })
  assert.ok("error" in luluPackage("0600X0900", PRINT_DEFAULTS, 900))
  assert.deepEqual(optionsOf("0600X0900.BW.STD.CW.060UC444.GXX"), { color: "BW", binding: "CW", paper: "060UC444", finish: "G" })
})
