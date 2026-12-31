import Link from "next/link"
import type { ReactNode } from "react"

export function Page({ back, children, narrow }: { back?: [string, string]; children: ReactNode; narrow?: boolean }) {
  return (
    <div className={`inner${narrow ? " narrow" : ""}`}>
      {back ? <Link href={back[0]} className="back">←  {back[1]}</Link> : null}
      {children}
    </div>
  )
}
export function Message({ title, text, link, children }: { title: string; text?: string; link?: [string, string]; children?: ReactNode }) {
  return (
    <Page narrow>
      <div className="message"><h1>{title}</h1>{text ? <p>{text}</p> : null}{children}{link ? <Link href={link[0]} className="link">{link[1]}</Link> : null}</div>
    </Page>
  )
}
