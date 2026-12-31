import type { Metadata } from "next"
import { Page } from "@/components/page"
import { settings } from "@/lib/server"

export const metadata: Metadata = { title: "Privacy policy" }
export default async function Privacy() {
  const { contactEmail } = await settings()
  return (
    <Page narrow><div className="prose">
      <h1>Privacy policy</h1>
      <p className="note">Draft for approval. Abu Ibrahim should review this, with legal advice if needed, before the site opens to the public.</p>
      <h2>Who we are</h2><p>Sunnah Consultations is run by Abu Ibrahim Fahad al-Keeni. For anything about your information, email <a href={`mailto:${contactEmail}`}>{contactEmail}</a>.</p>
      <h2>What we collect</h2><ul>
        <li><b>Counselling:</b> your name, email address, who is attending, the time you chose and your time zone. We don’t ask why you are booking, and calls are never recorded.</li>
        <li><b>Classes:</b> your name and email address, and any questions or messages you send during a class. Classes may be recorded. The room tells you when they are.</li>
        <li><b>Your account:</b> your name, email address and a protected form of your password. You need one to listen to recordings and read books.</li>
        <li><b>Books:</b> your orders, your reading place, and a delivery address if you order a printed copy.</li>
        <li><b>Reviews:</b> what you write and any photo you add, shown with your name once approved.</li>
        <li><b>Email updates:</b> your name and email address, once you have confirmed them.</li>
        <li><b>Security:</b> your internet address is used for a short time to stop abuse of our forms.</li></ul>
      <h2>Who helps us</h2><p>We share only what each service needs to do its job:</p><ul>
        <li>Cloudflare hosts the website, videos and live calls, and checks forms for bots.</li>
        <li>Stripe takes card payments. Your card details go straight to Stripe and never reach us.</li>
        <li>Resend delivers our emails.</li>
        <li>Lulu prints and posts some printed books, and receives your name, address, email and phone number to do so.</li></ul>
      <h2>Cookies</h2><p>We use only the cookies needed to keep you signed in and remember your bag. There is no advertising or tracking.</p><p>Where you stopped in a lesson, what you have finished and your chosen speed are saved in your own browser. They are not sent to us.</p>
      <h2>How long we keep it</h2><p>We keep order and payment records for as long as tax law requires. You can ask us to delete anything else.</p>
      <h2>Your rights</h2><p>You can ask to see, correct or delete your information, or object to how we use it. Every newsletter has an unsubscribe link. In the UK you can also complain to the Information Commissioner’s Office.</p>
    </div></Page>
  )
}
