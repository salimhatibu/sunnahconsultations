import Link from "next/link"

/** Shown in place of a recording to someone who isn't signed in. */
export function ListenGate({ title, description, next }: { title: string; description: string; next: string }) {
  const to = encodeURIComponent(next)
  return (
    <section className="panel slim">
      <h1>{title}</h1>
      {description ? <p>{description}</p> : null}
      <p className="note">Please create a free account, or sign in, to listen.</p>
      <p className="row"><Link href={`/account/sign-up?next=${to}`} className="btn">Create a free account</Link><Link href={`/account/sign-in?next=${to}`} className="btn white">Sign in</Link></p>
    </section>
  )
}
