import type { Metadata } from 'next';
import Link from 'next/link';
import { ContactLink, LegalPage } from '@/components/legal/LegalPage';

export const metadata: Metadata = { title: 'Help · Final Meal' };

export default function HelpPage() {
  return (
    <LegalPage title="Help">
      <h2>Add a dish</h2>
      <p>
        Tap the plus in the tab bar, choose a city, find the place, then name the dish. You can put
        it in your Final Meal or keep it as an Honorable Mention.
      </p>

      <h2>Share a list</h2>
      <p>
        Open Your lists and tap Share. Pick what to share: your five, everything, a city, a food
        type, a tag or a custom mix. You get a link anyone can open, and you can turn it off any
        time.
      </p>

      <h2>Make your account private</h2>
      <p>
        Go to Settings → Privacy &amp; safety and choose Private. Your name, @username and photo are
        always visible. Your picks, bio and home city on your profile are then only for followers
        you approve. Your picks still count on the map without your name, and lists you share by
        link open for anyone with the link.
      </p>

      <h2>Block or report</h2>
      <p>
        Tap More options on a profile, pick or list to block or report. Blocked accounts are listed
        in Settings → Privacy &amp; safety, where you can unblock them.
      </p>

      <h2>Download your data</h2>
      <p>
        Settings → Privacy &amp; safety → Download my data gives you one JSON file of everything you
        added.
      </p>

      <h2>Delete your account</h2>
      <p>
        Settings → Privacy &amp; safety → Delete account. It’s immediate and permanent. More on the{' '}
        <Link href="/delete-account">deletion page</Link>.
      </p>

      <h2>Contact us</h2>
      <p>
        Something not working, or an idea? Email <ContactLink />.
      </p>
    </LegalPage>
  );
}
