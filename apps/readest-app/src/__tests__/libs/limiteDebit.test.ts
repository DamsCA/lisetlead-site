import { beforeEach, describe, expect, it, vi } from 'vitest';

// Audit of 2 Dec 2026, hole 8: per-IP limits on the routes open to everyone,
// through Cloudflare's rate-limiting bindings; open when a binding is absent.

const cf = vi.hoisted(() => ({ getCloudflareContext: vi.fn() }));
vi.mock('@opennextjs/cloudflare', () => ({ getCloudflareContext: cf.getCloudflareContext }));

import { cleIp, sousLaLimite } from '@/libs/ouiread/limiteDebit';

const req = (headers: Record<string, string> = {}) =>
  new Request('https://lisetlead.com/api/retours', { method: 'POST', headers });

beforeEach(() => {
  cf.getCloudflareContext.mockReset();
});

describe('cleIp', () => {
  it("keys on Cloudflare's own client IP, never on X-Forwarded-For", () => {
    expect(cleIp(req({ 'cf-connecting-ip': '203.0.113.7', 'x-forwarded-for': '1.2.3.4' }))).toBe(
      '203.0.113.7',
    );
    expect(cleIp(req({ 'x-forwarded-for': '1.2.3.4' }))).toBe('sans-ip');
  });
});

describe('sousLaLimite', () => {
  it('asks the named binding with the IP as key', async () => {
    const limit = vi.fn().mockResolvedValue({ success: true });
    cf.getCloudflareContext.mockReturnValue({ env: { LIMITE_RETOURS: { limit } } });
    expect(await sousLaLimite('LIMITE_RETOURS', req({ 'cf-connecting-ip': '203.0.113.7' }))).toBe(
      true,
    );
    expect(limit).toHaveBeenCalledWith({ key: '203.0.113.7' });
  });

  it('says no once the binding says no', async () => {
    const limit = vi.fn().mockResolvedValue({ success: false });
    cf.getCloudflareContext.mockReturnValue({ env: { LIMITE_EVENEMENTS: { limit } } });
    expect(await sousLaLimite('LIMITE_EVENEMENTS', req())).toBe(false);
  });

  it('lets the request through without a binding, a context, or when the binding fails', async () => {
    cf.getCloudflareContext.mockReturnValue({ env: {} });
    expect(await sousLaLimite('LIMITE_RETOURS', req())).toBe(true);
    cf.getCloudflareContext.mockImplementation(() => {
      throw new Error('no context');
    });
    expect(await sousLaLimite('LIMITE_RETOURS', req())).toBe(true);
    cf.getCloudflareContext.mockReset().mockReturnValue({
      env: { LIMITE_RETOURS: { limit: vi.fn().mockRejectedValue(new Error('down')) } },
    });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(await sousLaLimite('LIMITE_RETOURS', req())).toBe(true);
  });
});
