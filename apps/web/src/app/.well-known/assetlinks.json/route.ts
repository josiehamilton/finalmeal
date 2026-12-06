import { assetLinks } from '@/lib/app-links';

export const dynamic = 'force-static';

/** The file Android fetches to verify that the app may open this site's links. */
export function GET() {
  return Response.json(assetLinks());
}
