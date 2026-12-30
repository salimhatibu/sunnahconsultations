/** One safe CSV cell. Names come from the public, so anything a spreadsheet would run as a formula is made plain text. */
const cell = (value: unknown) => { const t = String(value ?? ""); return `"${(typeof value === "string" && /^[=+\-@\t\r]/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"` }
export const csv = (name: string, rows: unknown[][]) => new Response(`\ufeff${rows.map((r) => r.map(cell).join(",")).join("\r\n")}\r\n`, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${name}"`, "cache-control": "private, no-store" } })
