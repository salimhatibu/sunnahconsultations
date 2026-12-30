import { escapeHtml } from "./html.ts"

export type EmailContent = {
  heading: string
  /** Already-safe HTML paragraphs, or plain text strings that will be escaped. */
  paragraphs?: string[]
  html?: string
  action?: { label: string; url: string }
  rows?: [string, string][]
  footer?: string
  unsubscribeUrl?: string
  preview?: string
}

const strip = (html: string) =>
  html.replace(/<br>/g, "\n").replace(/<\/(p|h2|h3|h4|li|blockquote)>/g, "\n\n").replace(/<a href="([^"]+)"[^>]*>(.*?)<\/a>/g, "$2 ($1)").replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").trim()

/** One email layout for every message, in the site's colours. Tables and inline styles, because mail clients need them. */
export function renderEmail(c: EmailContent): { html: string; text: string } {
  const body = (c.paragraphs ?? []).map((p) => `<p style="margin:0 0 16px">${escapeHtml(p)}</p>`).join("") + (c.html ?? "")
  const rows = c.rows?.length
    ? `<table role="presentation" width="100%" style="border-top:1px solid #dfd3c5;margin:8px 0 20px">${c.rows
        .map(([k, v]) => `<tr><td style="padding:10px 0;border-bottom:1px solid #dfd3c5;color:#77686d">${escapeHtml(k)}</td><td align="right" style="padding:10px 0;border-bottom:1px solid #dfd3c5;color:#33131d;font-weight:600">${escapeHtml(v)}</td></tr>`)
        .join("")}</table>`
    : ""
  const action = c.action
    ? `<p style="margin:24px 0"><a href="${escapeHtml(c.action.url)}" style="background:#691e32;color:#fcf8ef;text-decoration:none;font-weight:600;padding:14px 28px;border-radius:40px;display:inline-block">${escapeHtml(c.action.label)}</a></p>`
    : ""
  const unsubscribe = c.unsubscribeUrl ? `<br><a href="${escapeHtml(c.unsubscribeUrl)}" style="color:#77686d">Unsubscribe</a>` : ""
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(c.heading)}</title></head><body style="margin:0;background:#fcf8ef">${
    c.preview ? `<div style="display:none;max-height:0;overflow:hidden">${escapeHtml(c.preview)}</div>` : ""
  }<table role="presentation" width="100%"><tr><td align="center" style="padding:32px 16px"><table role="presentation" width="100%" style="max-width:560px;text-align:left;font-family:'DM Sans',Helvetica,Arial,sans-serif;font-size:17px;line-height:27px;color:#4d363d"><tr><td><p style="margin:0 0 28px;font-family:Lora,Georgia,serif;font-size:24px;color:#691e32">sunnah<em>consultations</em></p><h1 style="margin:0 0 18px;font-family:Lora,Georgia,serif;font-weight:400;font-size:30px;line-height:38px;color:#33131d">${escapeHtml(
    c.heading
  )}</h1>${body}${rows}${action}<p style="margin:32px 0 0;border-top:1px solid #dfd3c5;padding-top:18px;font-size:14px;line-height:22px;color:#77686d">${escapeHtml(c.footer ?? "Sunnah Consultations")}${unsubscribe}</p></td></tr></table></td></tr></table></body></html>`
  const text = [c.heading, ...(c.paragraphs ?? []), c.html ? strip(c.html) : "", ...(c.rows ?? []).map(([k, v]) => `${k}: ${v}`), c.action ? `${c.action.label}: ${c.action.url}` : "", c.footer ?? "Sunnah Consultations", c.unsubscribeUrl ? `Unsubscribe: ${c.unsubscribeUrl}` : ""]
    .filter(Boolean).join("\n\n")
  return { html, text }
}
