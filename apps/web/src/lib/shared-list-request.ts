import { cache } from 'react';
import { loadSharedList } from './shared-list';
import { serverClient } from './supabase-server';

/** One read of a shared list per request, shared by the page and its metadata (the preview image is its own request). */
export const loadSharedListForRequest = cache((slug: string) =>
  loadSharedList(slug, serverClient()),
);
