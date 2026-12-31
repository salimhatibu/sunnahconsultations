import { ViewTransition } from "react"

// A template is made afresh on each move within Duroos, so the page being left and the one arriving
// share a name and ink can cross from one to the other. duroos-motion.css draws it.
export default function DuroosPage({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition name="duroos-page" share="ink-page" enter="ink-page" exit="ink-page" default="none">
      <div>{children}</div>
    </ViewTransition>
  )
}
