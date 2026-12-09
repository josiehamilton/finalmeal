import type { Metadata } from 'next';
import { CallbackFlow } from './CallbackFlow';

export const metadata: Metadata = {
  title: 'Signing in',
  robots: { index: false },
};

const first = (value: string | string[] | undefined): string | null =>
  (Array.isArray(value) ? value[0] : value) ?? null;

export default async function CallbackPage({ searchParams }: PageProps<'/auth/callback'>) {
  const query = await searchParams;
  return (
    <CallbackFlow
      code={first(query.code)}
      providerError={first(query.error)}
      next={first(query.next)}
      action={first(query.do)}
    />
  );
}
