import type { ReactNode } from 'react'
import { Brand } from '@/components/layouts/brand'
import { LEGAL } from '@/config/legal'

export const metadata = { title: 'Privacy • TaraRelay' }

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-2.5">
      <h2 className="text-lg font-bold">{title}</h2>
      {children}
    </section>
  )
}

const List = ({ children }: { children: ReactNode }) => <ul className="grid list-disc gap-1.5 pl-5">{children}</ul>

/** Every statement here describes what the code does. Change both together, with docs/OPERATIONS.md. */
export default function Page() {
  const { operator, contactEmail, effective } = LEGAL
  const contact = contactEmail ? <a className="font-semibold break-all text-brand-text underline" href={`mailto:${contactEmail}`}>{contactEmail}</a> : <b>[contact email]</b>
  return (
    <main className="mx-auto grid max-w-2xl gap-7 px-5 py-8 leading-relaxed">
      <Brand />
      <header className="grid gap-2">
        <h1 className="text-2xl font-bold tracking-tight">Privacy</h1>
        <p className="text-muted">In effect from {effective ?? '[date]'}</p>
        {!(operator && contactEmail && effective) && <p role="note" className="rounded-xl bg-danger-pale px-3 py-2 text-sm text-danger-text">Draft. Not in effect until the missing details are filled in.</p>}
      </header>
      <p>TaraRelay helps a group travel together. It is run by <b>{operator ?? '[name of person or company]'}</b>, who decides how your data is used. We show no ads, use no tracking for ads, and do not sell your data.</p>

      <Section title="Your location">
        <List>
          <li>We use it only after you choose to share it or to search near you.</li>
          <li>While you share, members of that trip can see your latest position, speed and direction. That includes anyone who joins while you are sharing.</li>
          <li>Each position replaces the one before. We keep no history of where you went.</li>
          <li>Sharing ends when you stop it, at the time you chose (24 hours at most), when you leave or sign out, or when the trip ends. Your position is hidden at once, then deleted within minutes.</li>
          <li>The phone apps can keep sharing while your phone is locked or you use another app. Your phone shows when this is on. The website pauses when your phone locks.</li>
        </List>
      </Section>

      <Section title="What else we keep">
        <List>
          <li><b>Account:</b> your email address and the name you choose.</li>
          <li><b>Trips:</b> places, stops, dates, vehicles, packing lists and votes.</li>
          <li><b>Messages and alerts</b> you send to your trip, and who acknowledged them.</li>
          <li><b>Shared expenses:</b> amounts, who paid, who shares them, and earlier versions after an edit. We never ask for card or bank details.</li>
          <li><b>Photos</b> you add, with any caption or place you type. The location and camera details inside the photo file are removed before upload.</li>
          <li><b>Notifications,</b> if you turn them on: an address for your device.</li>
        </List>
        <p>Members of a trip can see what is added to it. People who leave or are removed cannot open the trip any more.</p>
        <p>The convoy radio is live only. We do not record it, and your microphone is on only while you hold the button.</p>
      </Section>

      <Section title="On your device">
        <p>We store what keeps you signed in, your last opened trip, and an itinerary if you save one for offline use. Signing out removes these. We use no advertising cookies.</p>
      </Section>

      <Section title="Companies that help run TaraRelay">
        <List>
          <li><b>Supabase</b> stores accounts, trips and photos, on servers in London, United Kingdom.</li>
          <li><b>Vercel</b> hosts the website and passes on notifications.</li>
          <li><b>Resend</b> sends sign-in codes to your email.</li>
          <li><b>Mapbox</b> draws the map and finds routes and places. It receives the area you look at, the places you search for and, when you search near you, your position rounded to about 100 metres.</li>
          <li><b>LiveKit</b> carries radio audio. It receives an ID for you and the trip, not your name.</li>
          <li><b>Notification services</b> from Apple, Google, Microsoft or Mozilla deliver alerts to your device. In the Android app, Google can read the sender’s name, the alert and the trip name. In browsers, the contents are encrypted. Locations are never included.</li>
        </List>
        <p>These companies also see technical details such as your IP address, and may handle data outside the Philippines.</p>
      </Section>

      <Section title="How long we keep it">
        <List>
          <li>You can remove your own photos at any time. Your messages stay until you delete your account.</li>
          <li>A trip stays until everyone on it has deleted their account. Its shared expenses stay with it, including cancelled ones.</li>
          <li>Notification addresses are deleted after 60 days without use.</li>
          <li>Backups made before a deletion can still hold a copy until those backups are deleted.</li>
        </List>
      </Section>

      <Section title="Delete your account">
        <p>Open <b>My trips</b> and choose <b>Delete my account</b>. This deletes your sign-in, name, messages, photos, vehicles and location. Trips with nobody else on them are deleted too.</p>
        <p>Shared expenses stay as “Deleted member”, so nobody’s balance changes. Stops, votes and lists you added also stay, and so does your name if someone else typed it in a message or title.</p>
        <p>Cannot sign in? Write to {contact}.</p>
      </Section>

      <Section title="Your rights">
        <p>Under the Philippine Data Privacy Act of 2012, you can ask for a copy of your data, have it corrected or deleted, object to how it is used, or withdraw your consent. Write to {contact}. You can also complain to the National Privacy Commission at privacy.gov.ph.</p>
      </Section>

      <Section title="Changes">
        <p>If we change this page, we will update the date at the top.</p>
      </Section>
    </main>
  )
}
