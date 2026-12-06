import { appleAppSiteAssociation } from '@/lib/app-links';

export const dynamic = 'force-static';

/** The file iOS fetches to learn that `/l/*` links belong to the app. No redirect, JSON, no extension. */
export function GET() {
  return Response.json(appleAppSiteAssociation());
}
