import { ImageResponse } from 'next/og';
import { WORDMARK_TEXT, colors, skull } from '@finalmeal/ui-tokens';
import { linkOrigin } from '@finalmeal/core';
import { ogContent } from '@/lib/og';
import type { OgContent } from '@/lib/og';
import { loadOgFonts } from '@/lib/og-fonts';
import { loadSharedList } from '@/lib/shared-list';
import { serverClient } from '@/lib/supabase-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const size = { width: 1200, height: 630 };

const TAGLINE = 'Five dishes. That’s it. Choose.';
// A live list is read on every request; no cache holds an older picture of it.
const HEADERS = { 'cache-control': 'no-store' };

const [, , skullWidth, skullHeight] = skull.viewBox.split(' ').map(Number);

function Skull({ height }: { height: number }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={skull.viewBox}
      width={(height * (skullWidth ?? 1)) / (skullHeight ?? 1)}
      height={height}
    >
      <path d={skull.path} fill={colors.ember} />
    </svg>
  );
}

function BrandCard() {
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 28,
        background: colors.night,
        color: colors.bone,
      }}
    >
      <Skull height={150} />
      <div
        style={{ display: 'flex', fontFamily: 'Instrument Serif', fontSize: 104, lineHeight: 1 }}
      >
        {WORDMARK_TEXT}
      </div>
      <div
        style={{
          display: 'flex',
          fontFamily: 'Newsreader',
          fontStyle: 'italic',
          fontWeight: 300,
          fontSize: 40,
          color: colors.smoke,
        }}
      >
        {TAGLINE}
      </div>
    </div>
  );
}

function titleSize(title: string): number {
  const n = [...title].length;
  return n <= 22 ? 76 : n <= 36 ? 60 : 48;
}

function ListCard({ content }: { content: OgContent }) {
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        padding: 64,
        gap: 56,
        background: colors.night,
        color: colors.bone,
      }}
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          flex: 1,
          minWidth: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <Skull height={34} />
          <div
            style={{ display: 'flex', fontFamily: 'Instrument Serif', fontSize: 38, lineHeight: 1 }}
          >
            {WORDMARK_TEXT}
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div
            style={{
              display: 'flex',
              fontFamily: 'Manrope',
              fontWeight: 700,
              fontSize: 20,
              letterSpacing: '0.14em',
              textTransform: 'uppercase',
              color: colors.dim,
            }}
          >
            {content.eyebrow}
          </div>
          <div
            style={{
              // Satori applies `lineClamp` only to a block container.
              display: 'block',
              maxWidth: 516,
              fontFamily: 'Newsreader',
              fontStyle: 'italic',
              fontWeight: 300,
              fontSize: titleSize(content.title),
              lineHeight: 1.05,
              lineClamp: 2,
              color: colors.bone,
            }}
          >
            {content.title}
          </div>
          <div
            style={{ display: 'flex', fontFamily: 'Manrope', fontSize: 28, color: colors.smoke }}
          >
            {content.meta}
          </div>
        </div>
        <div style={{ display: 'flex', fontFamily: 'Manrope', fontSize: 20, color: colors.smoke }}>
          {content.link}
        </div>
      </div>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          width: 500,
        }}
      >
        {content.rows.map((row, i) => (
          <div
            key={i}
            style={{
              display: 'flex',
              alignItems: 'baseline',
              gap: 18,
              padding: '14px 0',
              borderBottom:
                i < content.rows.length - 1 ? `1px solid ${colors.line}` : '1px solid transparent',
            }}
          >
            <div
              style={{
                display: 'flex',
                width: 28,
                fontFamily: 'Newsreader',
                fontStyle: 'italic',
                fontSize: 34,
                lineHeight: 1,
                color: colors.emberGlow,
              }}
            >
              {row.mark ?? ''}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
              <div
                style={{
                  // Satori applies `lineClamp` only to a block container.
                  display: 'block',
                  fontFamily: 'Newsreader',
                  fontSize: 34,
                  lineHeight: 1.1,
                  lineClamp: 1,
                  maxWidth: 420,
                }}
              >
                {row.dish}
              </div>
              <div
                style={{
                  display: 'block',
                  fontFamily: 'Manrope',
                  fontSize: 16,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  color: colors.dim,
                  lineClamp: 1,
                  maxWidth: 420,
                }}
              >
                {row.place}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * The list's link-preview picture (the page's `og:image`). One read of the list per request. When
 * the list is missing or the backend is down it is the brand card; when the fonts cannot be read it
 * is drawn in the default font rather than failing.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [fonts, result] = await Promise.all([
    loadOgFonts().catch(() => undefined),
    loadSharedList(slug, serverClient()),
  ]);
  const element =
    result.status === 'ok' ? (
      <ListCard
        content={ogContent(
          result.list,
          result.picks,
          linkOrigin(process.env.NEXT_PUBLIC_LINK_ORIGIN),
        )}
      />
    ) : (
      <BrandCard />
    );
  return new ImageResponse(element, { ...size, ...(fonts ? { fonts } : {}), headers: HEADERS });
}
