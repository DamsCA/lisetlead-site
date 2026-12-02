import { NextResponse } from 'next/server';
import { rejectionToHttp, resolveActiveShare } from '@/libs/shareServer';

// GET /api/share/[token]/og.png — the picture chat apps show for a share link.
//
// It used to be drawn per share with next/og's ImageResponse, which has a
// remote code execution flaw in our Next.js version (GHSA-vcvr-r3jv-pc5j,
// audit of 2 Dec 2026): code run there could read every secret of the site.
// It is now our brand card, the one the site's own pages use. Still a stable
// URL that answers 404 for a share that does not exist or was revoked.

interface RouteParams {
  params: Promise<{ token: string }>;
}

export async function GET(request: Request, { params }: RouteParams) {
  const { token } = await params;
  const result = await resolveActiveShare(token);
  if (!result.ok) {
    const { status, body } = rejectionToHttp(result.reason);
    return NextResponse.json(body, { status });
  }
  return NextResponse.redirect(new URL('/og-ouiread.png', request.url), {
    status: 302,
    headers: { 'Cache-Control': 'public, max-age=3600' },
  });
}
