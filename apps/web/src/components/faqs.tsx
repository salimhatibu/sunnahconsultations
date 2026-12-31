import { DialogButton } from "@sc/ui/dialog"
import type { Faq } from "@/lib/content"

export function Faqs({ faqs }: { faqs: Faq[] }) {
  return (
    <ul className="faqs">
      {faqs.map((f) => (
        <li key={f.id}><DialogButton className="faq" title={f.question} label={<><span>{f.question}</span><b aria-hidden="true">+</b></>}>{f.answer}</DialogButton></li>
      ))}
    </ul>
  )
}
