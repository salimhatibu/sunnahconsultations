/** A rating out of five, drawn as stars and read out as words. */
export function Stars({ value, count }: { value: number; count?: number }) {
  return (
    <span className="stars" role="img" aria-label={`${value.toFixed(1)} out of 5${count ? ` from ${count} ${count === 1 ? "review" : "reviews"}` : ""}`}>
      <span aria-hidden="true">{"★★★★★".slice(0, Math.round(value))}<i>{"★★★★★".slice(Math.round(value))}</i></span>{count ? <small aria-hidden="true"> ({count})</small> : null}
    </span>
  )
}
