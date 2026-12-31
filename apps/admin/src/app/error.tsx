"use client"
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return <div className="work"><h1>Something went wrong.</h1><p>Please try again. If it keeps happening, check the Worker’s logs in Cloudflare.</p><p><button type="button" className="btn" onClick={reset}>Try again</button></p></div>
}
