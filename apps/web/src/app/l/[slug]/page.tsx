import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { linkOrigin, listCountsLabel, listUrl, updatedAgo } from '@finalmeal/core';
import { ListBody } from '@/components/list/ListBody';
import { ListFooter } from '@/components/list/ListFooter';
import { WebHeader } from '@/components/list/WebHeader';
import { loadSharedListForRequest as load } from '@/lib/shared-list-request';
import styles from './page.module.css';

// Every view is live: the list is read from the database on each request, never cached.
export const dynamic = 'force-dynamic';

const UNREACHABLE = 'Can’t reach the kitchen right now.';

export async function generateMetadata({ params }: PageProps<'/l/[slug]'>): Promise<Metadata> {
  const { slug } = await params;
  const result = await load(slug);
  if (result.status === 'unavailable') return { title: 'Final Meal', robots: { index: false } };
  if (result.status === 'not_found') return { title: 'Final Meal' };
  const { list } = result;
  const description = `${listCountsLabel(list.pickCount, list.placeCount)}, shared by @${list.owner.username} on Final Meal.`;
  const url = listUrl(linkOrigin(process.env.NEXT_PUBLIC_LINK_ORIGIN), list.slug);
  return {
    title: list.title,
    description,
    openGraph: { title: list.title, description, type: 'website', url },
    twitter: { card: 'summary_large_image' },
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
  return (
    <ListBody
      list={result.list}
      picks={result.picks}
      view={view}
      updated={updatedAgo(result.list.updatedAt, new Date())}
    />
  );
}
