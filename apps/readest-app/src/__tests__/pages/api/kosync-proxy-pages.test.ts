import { describe, it, expect, vi, afterEach } from 'vitest';
import type { NextApiRequest, NextApiResponse } from 'next';

// Audit of 2 Dec 2026: /api/kosync took form posts from any site, matched its
// endpoints anywhere in the path, and sent the sync server's answer as it came,
// a page shown as lisetlead.com.

vi.mock('@/utils/cors', () => ({ corsAllMethods: {}, runMiddleware: async () => undefined }));

const call = async (body: Record<string, unknown>, contentType = 'application/json') => {
  const { default: handler } = await import('@/pages/api/kosync');
  const out = { status: 200, headers: {} as Record<string, string>, json: undefined as unknown };
  const res = {
    status(code: number) {
      out.status = code;
      return res;
    },
    setHeader(name: string, value: string) {
      out.headers[name.toLowerCase()] = value;
    },
    json(value: unknown) {
      out.json = value;
    },
    send() {
      throw new Error('raw answers are never sent');
    },
  } as unknown as NextApiResponse;
  await handler(
    { method: 'POST', headers: { 'content-type': contentType }, body } as NextApiRequest,
    res,
  );
  return out;
};

afterEach(() => vi.unstubAllGlobals());

describe('kosync proxy', () => {
  it('refuses a form posted from another site', async () => {
    const res = await call(
      { serverUrl: 'https://sync.example', endpoint: '/users/auth' },
      'application/x-www-form-urlencoded',
    );
    expect(res.status).toBe(415);
  });

  it('refuses an endpoint that only contains an allowed one', async () => {
    const res = await call({ serverUrl: 'https://sync.example', endpoint: '/evil/users/auth' });
    expect(res.status).toBe(400);
  });

  it('never hands back the sync server’s HTML as a page', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('<script>steal()</script>', { status: 200 })),
    );
    const res = await call({
      serverUrl: 'https://sync.example',
      endpoint: '/syncs/progress/abc123',
      method: 'GET',
    });
    expect(JSON.stringify(res.json)).not.toContain('<script>');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toContain('sandbox');
  });
});
