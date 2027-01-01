import { NextRequest, NextResponse } from 'next/server';
import { getSocialProofPayload } from '@/lib/social-proof-server';

export const dynamic = 'force-dynamic';

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 60;
const rateLimitStore = new Map<string, { count: number; resetAt: number }>();

function isRateLimited(key: string): boolean {
  const now = Date.now();
  if (rateLimitStore.size > 2000) {
    for (const [k, v] of rateLimitStore.entries()) {
      if (v.resetAt <= now) rateLimitStore.delete(k);
    }
  }
  const entry = rateLimitStore.get(key);
  if (!entry || entry.resetAt <= now) {
    rateLimitStore.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > RATE_LIMIT_MAX_REQUESTS;
}

function getAllowedOrigin(request: NextRequest): string | null {
  const origin = request.headers.get('origin');
  if (!origin) return null;
  const siteUrl = (
    process.env.NEXT_PUBLIC_BASE_URL || 'https://fusionmushroombarss.com'
  ).replace(/\/+$/, '');
  const reqOrigin = new URL(request.url).origin;
  if (origin === siteUrl || origin === reqOrigin) {
    return origin;
  }
  return null;
}

export async function GET(request: NextRequest) {
  const ip =
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
    request.headers.get('x-real-ip') ||
    'anonymous';

  if (isRateLimited(ip)) {
    return NextResponse.json(
      { enabled: false, mode: 'off', notices: [] },
      {
        status: 429,
        headers: {
          'Retry-After': '60',
          'Cache-Control': 'no-store',
        },
      }
    );
  }

  const allowedOrigin = getAllowedOrigin(request);
  const payload = await getSocialProofPayload();

  const headers: Record<string, string> = {
    'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=3600',
    'X-Robots-Tag': 'noindex, nofollow',
  };

  if (allowedOrigin) {
    headers['Access-Control-Allow-Origin'] = allowedOrigin;
    headers['Vary'] = 'Origin';
  }

  return NextResponse.json(payload, { status: 200, headers });
}
