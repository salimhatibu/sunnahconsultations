"use client"
import { useRef, type ReactNode } from "react"

/** A button that opens a dialog. The browser's own dialog element handles focus, Escape and the backdrop. */
export function DialogButton({ label, title, children, className, action }: { label: ReactNode; title: string; children: ReactNode; className?: string; action?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  return (
    <>
      <button type="button" className={className} aria-haspopup="dialog" onClick={() => ref.current?.showModal()}>{label}</button>
      <dialog ref={ref} className="dialog" aria-label={title} onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close() }}>
        <div className="dialog-body">
          <h2>{title}</h2>
          <div>{children}</div>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            {action}
            <button type="button" className="btn white" onClick={() => ref.current?.close()}>Close</button>
          </div>
        </div>
      </dialog>
    </>
  )
}
