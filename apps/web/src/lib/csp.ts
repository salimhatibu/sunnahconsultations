/** What a page may load. Everything not named here is refused by the browser. */
export function contentPolicy(nonce: string, streamCode?: string, localPay = ""): string {
  const stream = streamCode ? `https://customer-${streamCode}.cloudflarestream.com` : "https://*.cloudflarestream.com"
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'wasm-unsafe-eval'`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${stream}`,
    "font-src 'self' data:",
    `media-src 'self' blob: ${stream}`,
    `connect-src 'self' ${stream} https://api.stripe.com https://challenges.cloudflare.com https://*.realtime.cloudflare.com wss://*.realtime.cloudflare.com https://realtime.cloudflare.com ${localPay}`,
    "frame-src https://js.stripe.com https://hooks.stripe.com https://challenges.cloudflare.com",
    "worker-src 'self' blob:",
    "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'", "upgrade-insecure-requests",
  ].join("; ")
}

export const SECURITY_HEADERS = {
  "strict-transport-security": "max-age=31536000; includeSubDomains",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(self), microphone=(self), display-capture=(self), geolocation=(), payment=(self \"https://js.stripe.com\")",
  "cross-origin-opener-policy": "same-origin-allow-popups",
}
