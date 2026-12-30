export const adminPolicy = (nonce: string) => [
  "default-src 'self'", `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'wasm-unsafe-eval'`, "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self' data:", "media-src 'self' blob:",
  "connect-src 'self' https://*.cloudflarestream.com https://*.realtime.cloudflare.com wss://*.realtime.cloudflare.com https://realtime.cloudflare.com",
  "frame-src 'self' https://*.cloudflarestream.com", "worker-src 'self' blob:", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'", "upgrade-insecure-requests",
].join("; ")
export const HEADERS = {
  "strict-transport-security": "max-age=31536000; includeSubDomains", "x-content-type-options": "nosniff", "referrer-policy": "strict-origin-when-cross-origin", "x-robots-tag": "noindex",
  "permissions-policy": "camera=(self), microphone=(self), display-capture=(self), geolocation=(), payment=()",
}
