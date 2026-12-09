import type { Metadata } from 'next';
import { SUPPORT_EMAIL } from '@finalmeal/core';
import { ContactLink, LegalPage } from '@/components/legal/LegalPage';

export const metadata: Metadata = { title: 'Delete your Final Meal account' };

/** The public deletion page Google Play asks for. A draft for Josie’s approval (Decision 8). */
export default function DeleteAccountPage() {
  return (
    <LegalPage title="Delete your Final Meal account">
      <h2>In the app</h2>
      <p>
        <strong>Settings → Privacy &amp; safety → Delete account</strong>
      </p>
      <p>
        We send a fresh code to your email to confirm it’s you. Deleting is immediate and permanent.
      </p>

      <h2>What is deleted</h2>
      <p>
        Your profile, picks, photos, tags, follows, saves, blocks, shared lists, activity and
        notifications.
      </p>

      <h2>What is kept, without your name</h2>
      <p>
        Reports you filed, spots you added and dishes you introduced stay, with no link to you.
        Other people’s saves of your picks stay, without the “via” that pointed to you. Your list
        links stop working, and their addresses are never reused.
      </p>
      <p>
        Reports other people filed about your account are kept as they are (the report’s reason, any
        details the reporter wrote, and who it was about).
      </p>

      <h2>Without the app</h2>
      <p>
        Can’t open the app? Email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> from the
        address you sign in with; we delete the account within 30 days.
      </p>
      <p>
        Questions: <ContactLink />
      </p>
    </LegalPage>
  );
}
