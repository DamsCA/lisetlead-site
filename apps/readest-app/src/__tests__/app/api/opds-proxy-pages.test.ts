import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { GET } from '@/app/api/opds/proxy/route';

// Audit of 2 Dec 2026: a link to /api/opds/proxy?url=<attacker page> served the
// attacker's HTML from lisetlead.com, where its script could read the reader's
// session. Every answer is now sandboxed, never sniffed, a page is downloaded
// instead of shown, and the upstream's cookies never cross.

const proxyReq = (target: string) =>
  new NextRequest(`https://lisetlead.com/api/opds/proxy?url=${encodeURIComponent(target)}`);

const upstream = (body: string, status: number, headers: Record<string, string>) =>
  vi.fn(async () => new Response(body, { status, headers }));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('OPDS proxy answers never run as our pages', () => {
  beforeEach(() => undefined);

  it('sandboxes and downloads an HTML page, without its cookies', async () => {
    vi.stubGlobal(
      'fetch',
      upstream('<script>steal(localStorage.token)</script>', 200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Set-Cookie': 'sb=evil; Path=/',
        'Content-Security-Policy': "script-src 'unsafe-inline'",
      }),
    );
    const res = await GET(proxyReq('https://example.com/'));
    expect(res.status).toBe(200);
    expect(res.headers.get('content-security-policy')).toBe("sandbox; default-src 'none'");
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('content-disposition')).toBe('attachment');
    expect(res.headers.get('set-cookie')).toBeNull();
  });

  it('sandboxes an SVG and an error page too', async () => {
    vi.stubGlobal(
      'fetch',
      upstream('<svg onload="x()"/>', 200, { 'Content-Type': 'image/svg+xml' }),
    );
    const svg = await GET(proxyReq('https://example.com/a.svg'));
    expect(svg.headers.get('content-disposition')).toBe('attachment');
    expect(svg.headers.get('content-security-policy')).toContain('sandbox');

    vi.stubGlobal('fetch', upstream('<html>nope</html>', 404, { 'Content-Type': 'text/html' }));
    const missing = await GET(proxyReq('https://example.com/missing'));
    expect(missing.status).toBe(404);
    expect(missing.headers.get('content-security-policy')).toContain('sandbox');
    expect(missing.headers.get('content-disposition')).toBe('attachment');
  });

  it('still hands a catalog feed and its sign-in challenge to the reader', async () => {
    vi.stubGlobal(
      'fetch',
      upstream('<feed/>', 200, { 'Content-Type': 'application/atom+xml;profile=opds-catalog' }),
    );
    const feed = await GET(proxyReq('https://example.com/opds'));
    expect(feed.headers.get('content-type')).toBe('application/atom+xml;profile=opds-catalog');
    expect(feed.headers.get('content-disposition')).toBeNull();
    expect(await feed.text()).toBe('<feed/>');

    vi.stubGlobal(
      'fetch',
      upstream('', 401, { 'WWW-Authenticate': 'Basic realm="opds"', 'Content-Type': 'text/plain' }),
    );
    const locked = await GET(proxyReq('https://example.com/opds'));
    expect(locked.status).toBe(403);
    expect(locked.headers.get('www-authenticate')).toBe('Basic realm="opds"');
  });
});
