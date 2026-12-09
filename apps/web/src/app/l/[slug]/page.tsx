import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { linkOrigin, listCountsLabel, listUrl, updatedAgo } from '@finalmeal/core';
import { ListBody } from '@/components/list/ListBody';
import { ListFooter } from '@/components/list/ListFooter';
import { WebHeader } from '@/components/list/WebHeader';
import type { PendingResult } from '@/lib/pending-action';
import { loadSharedListForRequest as load } from '@/lib/shared-list-request';
import styles from './page.module.css';

// Every view is live: the list is read from the database on each request, never cached.
export const dynamic = 'force-dynamic';

const JOINED = ['saved', 'followed', 'requested', 'none'];
const UNREACHABLE = 'Can’t reach the kitchen right now.';

export async function generateMetadata({ params }: PageProps<'/l/[slug]'>): Promise<Metadata> {
  const { slug } = await params;
  const result = await load(slug);
  if (result.status === 'unavailable') return { title: 'Final Meal', robots: { index: false } };
  if (result.status === 'not_found') return { title: 'Final Meal' };
  const { list } = result;
  const description = `${listCountsLabel(list.pickCount, list.placeCount)}, shared by @${list.owner.username} on Final Meal.`;
  const url = listUrl(linkOrigin(process.env.NEXT_PUBLIC_LINK_ORIGIN), list.slug);
  // Path-relative: `metadataBase` (the link origin) makes it absolute. The image route reads the list itself.
  const image = {
    url: `/l/${list.slug}/preview`,
    width: 1200,
    height: 630,
    alt: `${list.title} on Final Meal`,
  };
  return {
    title: list.title,
    description,
    openGraph: { title: list.title, description, type: 'website', url, images: [image] },
    twitter: { card: 'summary_large_image', images: [image] },
    // A private person's list opens for anyone with the link, but search engines should not collect it.
    ...(list.owner.isPrivate ? { robots: { index: false } } : {}),
  };
}

export default async function SharedListPage({ params, searchParams }: PageProps<'/l/[slug]'>) {
  const { slug } = await params;
  const result = await load(slug);
  if (result.status === 'not_found') notFound();
  if (result.status === 'unavailable') {
    return (
      <div className={styles.shell}>
        <WebHeader />
        <main className={styles.unavailable}>
          <p className={styles.message}>{UNREACHABLE}</p>
        </main>
        <ListFooter />
      </div>
    );
  }
  const query = await searchParams;
  const view = query.view === 'map' ? 'map' : 'list';
  const rawJoined = Array.isArray(query.joined) ? query.joined[0] : query.joined;
  const joined = rawJoined && JOINED.includes(rawJoined) ? (rawJoined as PendingResult) : null;
  const rawReport = Array.isArray(query.report) ? query.report[0] : query.report;
  return (
    <ListBody
      list={result.list}
      picks={result.picks}
      view={view}
      joined={joined}
      reportOnArrival={rawReport === '1'}
      authError={(Array.isArray(query.auth_error) ? query.auth_error[0] : query.auth_error) === '1'}
      updated={updatedAgo(result.list.updatedAt, new Date())}
    />
  );
}
