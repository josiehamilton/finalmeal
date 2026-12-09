import type { Metadata } from 'next';
import Link from 'next/link';
import { SUPPORT_EMAIL } from '@finalmeal/core';
import { ContactLink, LegalPage } from '@/components/legal/LegalPage';

export const metadata: Metadata = { title: 'Privacy Policy · Final Meal' };

/** A draft for Josie’s approval (Decision 8). */
export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy">
      <h2>1. Who we are</h2>
      <p>
        Final Meal is a social food app where each person picks the five dishes for their final
        meal. Questions about this policy: <ContactLink />.
      </p>

      <h2>2. What you give us</h2>
      <ul>
        <li>Your email address, to sign you in.</li>
        <li>
          If you sign in with Google or Apple, the provider shares your name and email address (and,
          for Google, a link to your profile picture). They are stored with your sign-in record.
        </li>
        <li>Your profile: name, @username, photo, bio and home city.</li>
        <li>Your picks, notes, tags and dish photos.</li>
        <li>
          Who you follow, what you save, the lists you share, and the reports and blocks you make.
        </li>
      </ul>

      <h2>3. What the app records</h2>
      <ul>
        <li>A push token, if you allow notifications.</li>
        <li>
          The result of a device check and its App Attest key ID. Apart from the push token, the
          crash-report details below and our hosts’ logs, we keep no other device identifiers.
        </li>
        <li>
          Crash reports. They carry your account ID, the device model and operating system version,
          and a random ID for the app install. They carry no email or name.
        </li>
        <li>Our hosts’ server logs, which include IP addresses.</li>
        <li>
          A copy of what you last saw, kept on your phone so the app opens without a connection. It
          is cleared when you sign out.
        </li>
      </ul>

      <h2>4. Location, and what we never collect</h2>
      <p>
        If you tap Use my current location when choosing your home city, the app asks for your
        location once, uses it only to find the nearest city, and doesn’t keep it. Otherwise we
        never use your location. We never collect your contacts or advertising ID, and we don’t sell
        your data.
      </p>

      <h2>5. Who can see what</h2>
      <p>
        Your name, @username and photo are always visible. A Public account’s profile, picks and
        lists can be seen by anyone. With a Private account, your picks, bio and home city on your
        profile are only for followers you approve. Your picks still count on the map without your
        name, and lists you share by link open for anyone with the link. If you block someone, they
        can’t see or follow you. Your personal tags are only yours.
      </p>

      <h2>6. Services that process data for us</h2>
      <ul>
        <li>Supabase: the database, sign-in and photos.</li>
        <li>Vercel: the web pages.</li>
        <li>Expo and Apple / Google: delivering push notifications.</li>
        <li>Apple and Google: sign-in and device checks, if you use them.</li>
        <li>Resend: sign-in emails.</li>
        <li>Sentry: crash reports.</li>
        <li>OpenFreeMap: map tiles. It sees your IP address.</li>
        <li>Overture Maps and GeoNames: place and city data. No personal data goes to them.</li>
      </ul>

      <h2>7. Where it’s stored</h2>
      <p>Your data is stored with Supabase in its Canada (Central) region.</p>

      <h2>8. Keeping and deleting</h2>
      <p>
        You can delete your account in the app at any time, and it happens immediately. It removes
        your profile, picks, photos, tags, follows, saves, blocks, shared lists, activity and
        notifications. A few things stay, without your name: reports you filed, spots you added and
        dishes you introduced. Other people’s saves of your picks stay, without the “via” that
        pointed to you. Reports other people filed about your account are kept as they are (the
        report’s reason, any details the reporter wrote, and who it was about). Your list links stop
        working, and their addresses are never reused. See{' '}
        <Link href="/delete-account">how to delete your account</Link>.
      </p>

      <h2>9. Download your data</h2>
      <p>
        In the app, Settings → Privacy &amp; safety → Download my data gives you one JSON file of
        what you added or control.
      </p>

      <h2>10. Age</h2>
      <p>You must be 13 or older to use Final Meal.</p>

      <h2>11. Changes and contact</h2>
      <p>
        If this policy changes, we’ll update the date at the top. Contact us any time at{' '}
        <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
      </p>
    </LegalPage>
  );
}
