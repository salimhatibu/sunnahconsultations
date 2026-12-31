import { isAudioKey, type Recording } from "@sc/db"
import { minutes } from "./content"

const address = (r: Recording) => `/api/recordings/${r.slug}/video?v=${r.video_key?.slice(7, 15) ?? ""}`
export const source = (r: Recording) => (r.video_key && r.video_status === "ready" ? address(r) : null)
export const downloadOf = (r: Recording) => (isAudioKey(r.video_key) && r.video_status === "ready" ? `${address(r)}&download=1` : undefined)
export const aboutLesson = (r: Recording) => [minutes(r.duration_s), r.speaker, isAudioKey(r.video_key) ? "Audio" : "Video"].filter(Boolean).join("  •  ")
export const lessonDate = (r: Recording) => (r.published_at ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" }).format(new Date(r.published_at)) : "")
