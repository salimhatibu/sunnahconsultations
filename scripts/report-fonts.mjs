// Turns the site's fonts into TrueType for the PDF report. Run after changing them: node scripts/report-fonts.mjs
// Lora and DM Sans are used under the SIL Open Font License.
import { createRequire } from "node:module"
import { readFileSync, writeFileSync } from "node:fs"
import { inflateSync } from "node:zlib"

const require = createRequire(new URL("../apps/admin/package.json", import.meta.url))
const file = (name) => readFileSync(require.resolve(name))

/** A WOFF file is a TrueType font with each table compressed. */
function toSfnt(woff) {
  const count = woff.readUInt16BE(12), head = Buffer.alloc(12 + count * 16), tables = []
  head.writeUInt32BE(woff.readUInt32BE(4), 0); head.writeUInt16BE(count, 4)
  const power = Math.floor(Math.log2(count))
  head.writeUInt16BE(2 ** power * 16, 6); head.writeUInt16BE(power, 8); head.writeUInt16BE((count - 2 ** power) * 16, 10)
  let at = head.length
  for (let i = 0; i < count; i++) {
    const e = 44 + i * 20, offset = woff.readUInt32BE(e + 4), packed = woff.readUInt32BE(e + 8), size = woff.readUInt32BE(e + 12)
    const raw = woff.subarray(offset, offset + packed), table = Buffer.alloc((size + 3) & ~3)
    ;(packed < size ? inflateSync(raw) : raw).copy(table)
    woff.copy(head, 12 + i * 16, e, e + 4); head.writeUInt32BE(woff.readUInt32BE(e + 16), 16 + i * 16); head.writeUInt32BE(at, 20 + i * 16); head.writeUInt32BE(size, 24 + i * 16)
    tables.push(table); at += table.length
  }
  return Buffer.concat([head, ...tables])
}
const fonts = { serif: "@fontsource/lora/files/lora-latin-400-normal.woff", serifItalic: "@fontsource/lora/files/lora-latin-400-italic.woff", sans: "@fontsource/dm-sans/files/dm-sans-latin-400-normal.woff", bold: "@fontsource/dm-sans/files/dm-sans-latin-600-normal.woff" }
writeFileSync(new URL("../apps/admin/src/lib/report-fonts.ts", import.meta.url),
  `// Made by scripts/report-fonts.mjs. Lora and DM Sans, SIL Open Font License.\n${Object.entries(fonts).map(([k, v]) => `export const ${k} = "${toSfnt(file(v)).toString("base64")}"`).join("\n")}\n`)
