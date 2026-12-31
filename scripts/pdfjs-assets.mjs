// Copies the fonts, character maps and decoders the reader needs from pdfjs-dist into the public folder.
import { cpSync, mkdirSync } from "node:fs"
import { createRequire } from "node:module"
import { dirname, join } from "node:path"
const web = new URL("../apps/web/", import.meta.url).pathname
const from = dirname(createRequire(join(web, "package.json")).resolve("pdfjs-dist/package.json"))
mkdirSync(join(web, "public/pdfjs"), { recursive: true })
for (const name of ["cmaps", "standard_fonts", "wasm", "iccs"]) cpSync(join(from, name), join(web, "public/pdfjs", name), { recursive: true })
