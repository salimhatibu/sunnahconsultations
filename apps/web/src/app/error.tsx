"use client"
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return <div className="inner narrow"><div className="message"><h1>Something went wrong.</h1><p>Sorry about that. If you were paying, please check your email before trying again.</p><button type="button" className="btn" onClick={reset}>Try again</button></div></div>
}
