import type { Metadata } from 'next';
import { JoinFlow } from './JoinFlow';

export const metadata: Metadata = {
  title: 'Join Final Meal',
  robots: { index: false },
};

const first = (value: string | string[] | undefined): string | null =>
  (Array.isArray(value) ? value[0] : value) ?? null;

export default async function JoinPage({ searchParams }: PageProps<'/join'>) {
  const query = await searchParams;
  return <JoinFlow next={first(query.next)} action={first(query.do)} />;
}
