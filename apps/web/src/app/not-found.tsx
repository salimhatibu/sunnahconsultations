import { Message } from "@/components/page"
export default function NotFound() {
  return <Message title="We can’t find that page." text="It may have moved, or the link may be incomplete." link={["/", "Go to the home page"]} />
}
