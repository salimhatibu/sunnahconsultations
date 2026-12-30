// Writes a small sample PDF and puts it in the local library bucket, so the reader works on a fresh checkout.
import { execFileSync } from "node:child_process"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

const PAGES = 12
const objects = ["<< /Type /Catalog /Pages 2 0 R >>", `<< /Type /Pages /Count ${PAGES} /Kids [${Array.from({ length: PAGES }, (_, i) => `${4 + i * 2} 0 R`).join(" ")}] >>`, "<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman >>"]
for (let i = 0; i < PAGES; i++) {
  const text = `BT /F1 30 Tf 60 620 Td (Sample book) Tj /F1 14 Tf 0 -44 Td (Page ${i + 1} of ${PAGES}. Placeholder text for testing the reader.) Tj ET`
  objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 480 720] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`, `<< /Length ${text.length} >>\nstream\n${text}\nendstream`)
}
let pdf = "%PDF-1.4\n"
const offsets = objects.map((body, i) => { const at = pdf.length; pdf += `${i + 1} 0 obj\n${body}\nendobj\n`; return at })
const xref = pdf.length
pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`

const dir = mkdtempSync(join(tmpdir(), "sc-sample-"))
try {
  const file = join(dir, "sample.pdf")
  writeFileSync(file, pdf)
  execFileSync("pnpm", ["--filter", "@sc/web", "exec", "wrangler", "r2", "object", "put", "sunnahconsultations-library/books/sample.pdf", `--file=${file}`, "--content-type=application/pdf", "--local", "--persist-to", "../../.wrangler/state"], { stdio: "inherit" })
} finally {
  rmSync(dir, { recursive: true, force: true })
}
