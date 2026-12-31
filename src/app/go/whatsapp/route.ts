import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * Legacy redirect endpoint kept for backward compatibility.
 * Forwards cleanly to /contact/whatsapp preserving query parameters.
 */
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const target = new URL(`/contact/whatsapp${url.search}`, url.origin);
  return NextResponse.redirect(target, {
    status: 302,
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      'X-Robots-Tag': 'noindex, nofollow',
      'Referrer-Policy': 'no-referrer',
    },
  });
}
