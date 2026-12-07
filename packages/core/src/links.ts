/** The one place the share-link domain lives. Local stacks override the origin, not this value. */
export const LINK_DOMAIN = 'finalmeal.app';

/**
 * The origin share links use: the override's origin (no path, query or credentials) when it is an http(s) URL,
 * otherwise `https://<LINK_DOMAIN>`.
 */
export function linkOrigin(override?: string | null): string {
  const fallback = `https://${LINK_DOMAIN}`;
  const value = override?.trim();
  if (!value) return fallback;
  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return fallback;
    return url.origin;
  } catch {
    return fallback;
  }
}

/** `<origin>/l/<slug>` */
export function listUrl(origin: string, slug: string): string {
  return `${origin}/l/${slug}`;
}

/** A URL without its scheme: `finalmeal.app/l/josies-vancouver`. */
export function displayLink(url: string): string {
  return url.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '');
}

export const LIST_PATH_PATTERN = /^\/l\/([a-z0-9-]{3,60})$/i;

/** The slug in a `/l/<slug>` path, or null when the path is anything else. */
export function slugFromPath(path: string): string | null {
  return LIST_PATH_PATTERN.exec(path)?.[1] ?? null;
}
