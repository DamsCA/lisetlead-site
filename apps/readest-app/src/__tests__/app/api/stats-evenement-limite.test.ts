import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

// Audit of 2 Dec 2026, hole 8: the audience count is open to everyone and adds
// a Supabase row per call. Now a per-IP limit stops a flood before the insert.

const sousLaLimiteMock = vi.fn();
const inserts: Array<Record<string, unknown>> = [];

vi.mock('@/libs/ouiread/limiteDebit', () => ({
  sousLaLimite: (...a: unknown[]) => sousLaLimiteMock(...a),
}));
vi.mock('@/utils/empreinte', () => ({
  COOKIE_PROPRIETAIRE: 'lel_proprietaire',
  empreinteVisiteur: async () => 'visiteur',
  empreinteReseau: async () => 'reseau',
}));
vi.mock('@/utils/supabase', () => ({
  createSupabaseAdminClient: () => ({
    from: () => ({
      insert: async (row: Record<string, unknown>) => {
        inserts.push(row);
        return { error: null };
      },
    }),
  }),
}));

import { POST } from '@/app/api/stats/evenement/route';

const UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36';
const evenement = (e: string, ua = UA) =>
  POST(
    new NextRequest('https://lisetlead.com/api/stats/evenement', {
      method: 'POST',
      headers: { 'user-agent': ua, 'cf-connecting-ip': '203.0.113.7' },
      body: JSON.stringify({ e, p: '/library', r: '', c: false }),
    }),
  );

beforeEach(() => {
  sousLaLimiteMock.mockReset().mockResolvedValue(true);
  inserts.length = 0;
});

describe('POST /api/stats/evenement', () => {
  it('records an event under the limit', async () => {
    const res = await evenement('vue');
    expect(res.status).toBe(204);
    expect(sousLaLimiteMock).toHaveBeenCalledWith('LIMITE_EVENEMENTS', expect.anything());
    expect(inserts).toHaveLength(1);
  });

  it('records nothing once the IP is over the limit', async () => {
    sousLaLimiteMock.mockResolvedValue(false);
    const res = await evenement('vue');
    expect(res.status).toBe(429);
    expect(inserts).toEqual([]);
  });

  it('does not spend the limit on events it drops anyway', async () => {
    await evenement('inconnu');
    await evenement('vue', 'Googlebot/2.1');
    expect(sousLaLimiteMock).not.toHaveBeenCalled();
    expect(inserts).toEqual([]);
  });
});
