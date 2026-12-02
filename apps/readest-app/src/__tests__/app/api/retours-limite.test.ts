import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

// Audit of 2 Dec 2026, hole 8: « Signaler un problème » is open to everyone and
// stores a screenshot per message in R2. Now: a per-IP limit, a smaller
// screenshot, and a body cap checked before the body is read.

const sousLaLimiteMock = vi.fn();
const puts: string[] = [];

vi.mock('@/libs/ouiread/limiteDebit', () => ({
  sousLaLimite: (...a: unknown[]) => sousLaLimiteMock(...a),
}));
vi.mock('@/libs/ouiread/retoursServeur', () => ({
  bucketRetours: () => ({
    put: async (key: string) => {
      puts.push(key);
    },
  }),
  estAdmin: async () => ({ user: null, admin: false }),
}));
vi.mock('@/utils/access', () => ({
  validateUserAndToken: async () => ({ user: null }),
}));

import { POST } from '@/app/api/retours/route';
import { CAPTURE_MAX_OCTETS } from '@/libs/ouiread/retours';

const envoi = (corps: unknown, headers: Record<string, string> = {}) =>
  POST(
    new NextRequest('https://lisetlead.com/api/retours', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'cf-connecting-ip': '203.0.113.7',
        ...headers,
      },
      body: typeof corps === 'string' ? corps : JSON.stringify(corps),
    }),
  );

const message = { type: 'bug', message: 'Le bouton Écouter ne marche pas', contexte: {} };

beforeEach(() => {
  sousLaLimiteMock.mockReset().mockResolvedValue(true);
  puts.length = 0;
});

describe('POST /api/retours', () => {
  it('stores a message under the limit', async () => {
    const res = await envoi(message);
    expect(res.status).toBe(200);
    expect(sousLaLimiteMock).toHaveBeenCalledWith('LIMITE_RETOURS', expect.anything());
    expect(puts).toHaveLength(1);
  });

  it('stores nothing once the IP is over the limit', async () => {
    sousLaLimiteMock.mockResolvedValue(false);
    const res = await envoi(message);
    expect(res.status).toBe(429);
    expect(res.headers.get('Retry-After')).toBe('60');
    expect(puts).toEqual([]);
  });

  it('refuses an announced body bigger than any real message, before the limiter', async () => {
    const res = await envoi(message, { 'content-length': String(2_000_000) });
    expect(res.status).toBe(413);
    expect(sousLaLimiteMock).not.toHaveBeenCalled();
    expect(puts).toEqual([]);
  });

  it('refuses a body too big even without an announced length', async () => {
    const res = await envoi({ ...message, bourrage: 'x'.repeat(600_000) });
    expect(res.status).toBe(413);
    expect(puts).toEqual([]);
  });

  it('takes screenshots up to 250 KB only', async () => {
    expect(CAPTURE_MAX_OCTETS).toBe(250_000);
    const trop = 'A'.repeat(Math.ceil(((CAPTURE_MAX_OCTETS + 1000) * 4) / 3));
    const res = await envoi({ ...message, capture: `data:image/jpeg;base64,${trop}` });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('CAPTURE_TOO_BIG');
    expect(puts).toEqual([]);
  });

  it('stores a screenshot within the cap, with the message', async () => {
    const image = 'A'.repeat(Math.floor((200_000 * 4) / 3 / 4) * 4);
    const res = await envoi({ ...message, capture: `data:image/jpeg;base64,${image}` });
    expect(res.status).toBe(200);
    expect(puts).toHaveLength(2);
  });
});
