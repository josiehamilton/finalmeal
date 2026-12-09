/**
 * Removes personal data from a crash report before it leaves the device or server. A structural
 * type keeps core free of any Sentry import; Sentry's event and breadcrumb types fit it.
 */
export interface CrashBreadcrumbLike {
  category?: string;
  message?: string;
  data?: Record<string, unknown>;
}

export interface CrashEventLike {
  message?: string;
  user?: Record<string, unknown>;
  request?: {
    url?: string;
    query_string?: unknown;
    data?: unknown;
    cookies?: unknown;
    headers?: unknown;
  };
  exception?: { values?: { value?: string }[] };
  breadcrumbs?: CrashBreadcrumbLike[];
}

const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/g;

function scrubText(value: string): string {
  return value.replace(EMAIL, '[email]');
}

/** Drops the whole query (it can hold the one-time sign-in `code`); keeps the path. */
function stripQuery(url: string): string {
  const cut = url.search(/[?#]/);
  return cut === -1 ? url : url.slice(0, cut);
}

/** Null for breadcrumbs that must not be kept (console output can hold anything). */
export function scrubBreadcrumb<T extends CrashBreadcrumbLike>(crumb: T): T | null {
  if (crumb.category === 'console') return null;
  const out: T = { ...crumb };
  if (typeof out.message === 'string') out.message = scrubText(out.message);
  if (out.data) {
    out.data = Object.fromEntries(
      Object.entries(out.data).map(([k, v]) => [k, typeof v === 'string' ? scrubText(v) : v]),
    );
  }
  return out;
}

export function scrubEvent<T extends CrashEventLike>(event: T): T {
  const out: CrashEventLike = { ...event };
  if (typeof out.message === 'string') out.message = scrubText(out.message);
  if (out.user) {
    const id = out.user.id;
    if (id === undefined || id === null) delete out.user;
    else out.user = { id };
  }
  if (out.request) {
    const request = { ...out.request };
    for (const key of ['data', 'cookies', 'headers', 'query_string'] as const) delete request[key];
    out.request =
      typeof request.url === 'string' ? { ...request, url: stripQuery(request.url) } : request;
  }
  if (out.exception?.values) {
    out.exception = {
      ...out.exception,
      values: out.exception.values.map((v) =>
        typeof v.value === 'string' ? { ...v, value: scrubText(v.value) } : v,
      ),
    };
  }
  if (out.breadcrumbs) {
    out.breadcrumbs = out.breadcrumbs
      .map((b) => scrubBreadcrumb(b))
      .filter((b): b is CrashBreadcrumbLike => b !== null);
  }
  return out as T;
}
