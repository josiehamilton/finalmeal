import type { Metadata } from 'next';
import { ContactLink, LegalPage } from '@/components/legal/LegalPage';

export const metadata: Metadata = { title: 'Terms of Service · Final Meal' };

/** A draft for Josie’s approval (Decision 8). */
export default function TermsPage() {
  return (
    <LegalPage title="Terms of Service" updated="2026-12-12">
      <h2>1. Using Final Meal</h2>
      <p>
        You need an account to pick dishes and follow people. Keep your sign-in to yourself, give us
        a real email address, and be 13 or older.
      </p>

      <h2>2. Your content</h2>
      <p>
        What you post is yours. By posting it, you let Final Meal show it to the people your
        settings allow, in the app, on the web and in the lists you share.
      </p>

      <h2>3. Rules</h2>
      <ul>
        <li>Pick real dishes you ate.</li>
        <li>No spam, no fake or paid picks, and no undisclosed owner or staff picks.</li>
        <li>No hate speech, slurs or harassment. We remove it and may close the account.</li>
        <li>No sharing other people’s private information.</li>
        <li>Follow the law.</li>
      </ul>

      <h2>4. Reports and moderation</h2>
      <p>
        Anyone can report a person, pick, spot or list. We may review reports, flag an account so
        its picks stop counting, or remove content or accounts that break these rules.
      </p>

      <h2>5. Ending your account</h2>
      <p>
        You can delete your account in the app at any time. We may end an account that breaks these
        rules.
      </p>

      <h2>6. The app as is</h2>
      <p>
        Final Meal is provided as is, with no warranty. Restaurant details come from public data and
        may be wrong or out of date. To the extent the law allows, Final Meal isn’t liable for
        losses that come from using it.
      </p>

      <h2>7. Governing law</h2>
      <p>These terms are governed by the laws of British Columbia, Canada.</p>

      <h2>8. Changes and contact</h2>
      <p>
        If these terms change, we’ll update the date at the top. Contact us any time at{' '}
        <ContactLink />.
      </p>
    </LegalPage>
  );
}
