import { DuroosMotion } from "@/components/duroos-motion"

export default function DuroosLayout({ children }: { children: React.ReactNode }) {
  return <>{children}<DuroosMotion /></>
}
