import { READEST_OPDS_USER_AGENT } from '@/services/constants';
import { NextRequest, NextResponse } from 'next/server';
import { deserializeOPDSCustomHeaders } from '@/app/opds/utils/customHeaders';
import { isBlockedHost } from '@/utils/network';

// Cap redirect hops so the SSRF host check below can re-run on every one.
const MAX_REDIRECTS = 5;

/**
 * Fetch the target while running the SSRF host check on every redirect hop.
 * `fetch`'s default `redirect: 'follow'` would let a public URL 302 to an
 * internal address (e.g. the cloud metadata endpoint) after our initial host
 * check passed, so we follow redirects manually and re-validate each hop.
 * Throws `SsrfBlockedError` when a hop targets a blocked host or scheme.
 */
class SsrfBlockedError extends Error {}

async function fetchFollowingRedirects(
  startUrl: string,
  init: { method: 'GET' | 'HEAD'; headers: Headers; signal: AbortSignal },
): Promise<Response> {
  let currentUrl = startUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const parsed = new URL(currentUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new SsrfBlockedError('Only http(s) URLs are supported');
    }
    if (isBlockedHost(parsed.hostname)) {
      throw new SsrfBlockedError('This URL is not allowed');
    }
    const response = await fetch(currentUrl, { ...init, redirect: 'manual' });
    if (response.status >= 300 && response.status < 400 && response.headers.has('location')) {
      currentUrl = new URL(response.headers.get('location')!, currentUrl).toString();
      continue;
    }
    return response;
  }
  throw new SsrfBlockedError('Too many redirects');
}

/**
 * What the proxy hands back must never run as a page of lisetlead.com: a link
 * to /api/opds/proxy?url=<attacker page> used to serve the attacker's HTML from
 * our own origin, where its script could read the reader's session (audit of
 * 2 Dec 2026). Only the headers the OPDS reader needs are forwarded (never
 * Set-Cookie), and every answer is sandboxed: no script, no origin, no sniffing.
 * The reader fetches these answers, so none of this changes what it sees.
 */
const FORWARDED_HEADERS = [
  'content-type',
  'content-disposition',
  'content-language',
  'etag',
  'last-modified',
  'www-authenticate',
];
const PAGE_TYPES = /(text\/html|xhtml|svg|javascript|ecmascript)/i;

const SAFE_HEADERS: Record<string, string> = {
  'Content-Security-Policy': "sandbox; default-src 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const proxyHeaders = (upstream: Headers, extras: Record<string, string> = {}): Headers => {
  const h = new Headers();
  for (const name of FORWARDED_HEADERS) {
    const value = upstream.get(name);
    if (value) h.set(name, value);
  }
  for (const [key, value] of Object.entries(extras)) h.set(key, value);
  // A page opened straight from the address bar is downloaded, never shown.
  if (PAGE_TYPES.test(h.get('content-type') ?? '')) h.set('Content-Disposition', 'attachment');
  for (const [key, value] of Object.entries(SAFE_HEADERS)) h.set(key, value);
  return h;
};

async function handleRequest(request: NextRequest, method: 'GET' | 'HEAD') {
  // Cloudflare Workers incorrectly decodes %26 to & in the url parameter value,
  // causing query parameters within the proxied URL (like &start_index=26) to be
  // treated as separate top-level parameters instead of part of the url value.
  // We work around this by manually extracting the url parameter - capturing everything
  // from 'url=' until we hit our known parameters (&stream=, &auth=, or &headers=), then decoding it.
  const fullUrl = request.url;
  const urlParamStart = fullUrl.indexOf('url=') + 4;
  const streamParam = fullUrl.lastIndexOf('&stream=');
  const authParam = fullUrl.lastIndexOf('&auth=');
  const headersParam = fullUrl.lastIndexOf('&headers=');
  const urlParamEnd = Math.min(
    ...[streamParam, authParam, headersParam].filter((i) => i > 0),
    fullUrl.length,
  );
  const encodedUrl = fullUrl.substring(urlParamStart, urlParamEnd);
  const url = decodeURIComponent(encodedUrl);
  const auth = request.nextUrl.searchParams.get('auth');
  const stream = request.nextUrl.searchParams.get('stream');
  const customHeaders = deserializeOPDSCustomHeaders(request.nextUrl.searchParams.get('headers'));

  if (!url) {
    return NextResponse.json(
      { error: 'Missing URL parameter. Usage: /api/opds/proxy?url=YOUR_OPDS_URL' },
      { status: 400 },
    );
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch {
    return NextResponse.json({ error: 'Invalid URL format' }, { status: 400 });
  }

  // SSRF guard: this proxy fetches an arbitrary client-supplied URL server-side,
  // so reject non-http(s) schemes and internal/loopback/link-local targets
  // before making any request (the redirect loop re-checks every hop).
  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    return NextResponse.json({ error: 'Only http(s) URLs are supported' }, { status: 400 });
  }
  if (isBlockedHost(parsedUrl.hostname)) {
    return NextResponse.json({ error: 'This URL is not allowed' }, { status: 400 });
  }

  try {
    console.log(`[OPDS Proxy] ${method}: ${url}`);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    const headers = new Headers({
      'User-Agent': READEST_OPDS_USER_AGENT,
      Accept: 'application/atom+xml, application/xml, text/xml, application/json, */*',
    });

    for (const [key, value] of Object.entries(customHeaders)) {
      headers.set(key, value);
    }

    if (auth) {
      headers.set('Authorization', auth);
    }

    const response = await fetchFollowingRedirects(url, {
      method,
      headers,
      signal: controller.signal,
    });

    clearTimeout(timeout);

    if (!response.ok) {
      console.error(`[OPDS Proxy] HTTP ${response.status} for ${url}`);
      if (method === 'HEAD') {
        if (response.status === 401) {
          return new NextResponse(null, {
            status: 403,
            headers: proxyHeaders(response.headers, { 'Cache-Control': 'no-store' }),
          });
        }
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.text();
      if (response.status === 401) {
        return new NextResponse(data, {
          status: 403,
          headers: proxyHeaders(response.headers, { 'Cache-Control': 'no-store' }),
        });
      }
      return new NextResponse(data, {
        status: response.status,
        headers: proxyHeaders(response.headers, { 'Cache-Control': 'no-store' }),
      });
    }

    const contentType = response.headers.get('Content-Type') || 'text/xml';
    const contentLength = response.headers.get('Content-Length');
    const contentEncoding = response.headers.get('Content-Encoding');
    const transferEncoding = response.headers.get('Transfer-Encoding');
    const upstreamContentDisposition = response.headers.get('Content-Disposition');
    console.log(
      `[OPDS Proxy] upstream OK: ${url} ` +
        `content-type=${contentType} content-length=${contentLength ?? '(none)'} ` +
        `content-encoding=${contentEncoding ?? '(none)'} ` +
        `transfer-encoding=${transferEncoding ?? '(none)'} ` +
        `content-disposition=${upstreamContentDisposition ?? '(none)'}`,
    );

    // Only the headers listed in FORWARDED_HEADERS cross the proxy: never
    // content-encoding (fetch() already decoded the body) nor content-length
    // (set below to the bytes actually sent), nor hop-by-hop headers.
    const buildResponseHeaders = (extras: Record<string, string>) => {
      // Don't cache file downloads — a single broken response would otherwise
      // be cached for 5 minutes and keep returning 0 bytes. Catalog feeds
      // (XML/JSON) are still cacheable.
      const isFileDownload =
        stream === 'true' ||
        (upstreamContentDisposition ?? '').toLowerCase().includes('attachment');
      return proxyHeaders(response.headers, {
        'Cache-Control': isFileDownload ? 'no-store' : 'public, max-age=300',
        ...extras,
      });
    };

    if (method === 'HEAD') {
      console.log(`[OPDS Proxy] HEAD Success: ${url}`);
      return new NextResponse(null, {
        status: 200,
        headers: buildResponseHeaders({
          'Content-Type': contentType,
          ...(contentLength ? { 'Content-Length': contentLength } : {}),
        }),
      });
    }

    if (stream === 'true' && contentLength && parseInt(contentLength) > 1024 * 1024) {
      console.log(`[OPDS Proxy] Streaming: ${url} (${contentLength} bytes)`);
      const headers = buildResponseHeaders({
        'Content-Type': contentType,
        // Surface the upstream length to the client without setting the real
        // Content-Length header (which must match the streamed bytes — and
        // we let Next.js / the runtime compute that).
        'X-Content-Length': contentLength,
        'Access-Control-Expose-Headers': 'X-Content-Length',
      });
      return new NextResponse(response.body, { status: 200, headers });
    } else {
      const buf = await response.arrayBuffer();
      const length = buf.byteLength;
      console.log(`[OPDS Proxy] Buffered Success: ${url} (${length} bytes)`);
      return new NextResponse(buf, {
        status: 200,
        headers: buildResponseHeaders({
          'Content-Type': contentType,
          'Content-Length': length.toString(),
        }),
      });
    }
  } catch (error) {
    console.error('[OPDS Proxy] Error:', error);

    if (error instanceof SsrfBlockedError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    if (error instanceof Error) {
      if (error.name === 'AbortError') {
        return NextResponse.json(
          { error: 'Request timeout - the OPDS server took too long to respond' },
          { status: 504 },
        );
      }

      return NextResponse.json(
        {
          error: error.message,
          url: url,
          hint: 'Check if the OPDS URL is accessible and returns valid OPDS/Atom/JSON content',
        },
        { status: 500 },
      );
    }

    return NextResponse.json({ error: 'Failed to fetch OPDS feed', url: url }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  return handleRequest(request, 'GET');
}

export async function HEAD(request: NextRequest) {
  return handleRequest(request, 'HEAD');
}

export async function OPTIONS(_: NextRequest) {
  return new NextResponse(null, {
    status: 200,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  });
}
