import { beforeEach, describe, expect, it, vi } from 'vitest';

// Google Play notifications (RTDN), audit of 2 Dec 2026: the route used to
// accept anyone when GOOGLE_RTDN_VERIFICATION_TOKEN was not set (live probe:
// 200 without token). It now refuses every call unless the push URL carries
// the configured secret.

const hooks = vi.hoisted(() => ({
  handleGoogleNotification: vi.fn(),
  recordIapWebhook: vi.fn(),
}));

vi.mock('@/libs/payment/iap/google/notifications', () => ({
  handleGoogleNotification: hooks.handleGoogleNotification,
}));
vi.mock('@/libs/payment/iap/telemetry', () => ({
  recordIapWebhook: hooks.recordIapWebhook,
}));

import { POST } from '@/app/api/google/notifications/route';

const appel = (query = '', body: unknown = { message: { data: 'abc' } }) =>
  new Request(`https://lisetlead.com/api/google/notifications${query}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

beforeEach(() => {
  hooks.handleGoogleNotification.mockReset().mockResolvedValue({ handled: true });
  hooks.recordIapWebhook.mockReset();
  delete process.env['GOOGLE_RTDN_VERIFICATION_TOKEN'];
});

describe('POST /api/google/notifications — shared secret', () => {
  it('refuses everything while the secret is not configured', async () => {
    const res = await POST(appel('?token=nimporte'));
    expect(res.status).toBe(401);
    expect(hooks.handleGoogleNotification).not.toHaveBeenCalled();
    expect(hooks.recordIapWebhook).toHaveBeenCalledWith(
      expect.objectContaining({ outcome: 'rejected', reason: 'token_not_configured' }),
    );
  });

  it('refuses an empty message too when the secret is not configured', async () => {
    const res = await POST(appel('', { message: {} }));
    expect(res.status).toBe(401);
  });

  it('refuses a call without a token or with a wrong one', async () => {
    process.env['GOOGLE_RTDN_VERIFICATION_TOKEN'] = 'le-bon-secret';
    expect((await POST(appel())).status).toBe(401);
    expect((await POST(appel('?token=le-bon-secreT'))).status).toBe(401);
    expect((await POST(appel('?token=le-bon-secret-plus'))).status).toBe(401);
    expect(hooks.handleGoogleNotification).not.toHaveBeenCalled();
  });

  it('hands a message with the right token to the handler', async () => {
    process.env['GOOGLE_RTDN_VERIFICATION_TOKEN'] = 'le-bon-secret';
    const res = await POST(appel('?token=le-bon-secret'));
    expect(res.status).toBe(200);
    expect(hooks.handleGoogleNotification).toHaveBeenCalledWith('abc');
  });

  it('acknowledges an empty Pub/Sub message that carries the token', async () => {
    process.env['GOOGLE_RTDN_VERIFICATION_TOKEN'] = 'le-bon-secret';
    const res = await POST(appel('?token=le-bon-secret', { message: {} }));
    expect(res.status).toBe(200);
    expect(hooks.handleGoogleNotification).not.toHaveBeenCalled();
  });
});
