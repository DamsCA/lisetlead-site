import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The phone apps without a network: Supabase cannot renew a session that is an hour
// old, and answers « no session » after half a minute. The reader is still signed in
// (context/AuthContext.tsx keeps the copy, and removes it when they sign out).

const getSession = vi.fn();
vi.mock('@/utils/supabase', () => ({ supabase: { auth: { getSession: () => getSession() } } }));
vi.mock('@/services/environment', () => ({ isWebAppPlatform: () => false }));

import { getAccessToken, getUserID } from '@/utils/access';

const session = (s: unknown) => getSession.mockResolvedValue({ data: { session: s } });

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.setItem('token', 'garde');
  localStorage.setItem('user', JSON.stringify({ id: 'u1' }));
});
afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('who is signed in, for our own requests', () => {
  it('what Supabase says, first', async () => {
    session({ access_token: 'neuf', user: { id: 'u2' } });
    expect(await getAccessToken()).toBe('neuf');
    expect(await getUserID()).toBe('u2');
  });

  it('a session that could not be renewed is still a reader signed in', async () => {
    session(null);
    expect(await getAccessToken()).toBe('garde');
    expect(await getUserID()).toBe('u1');
  });

  it('without a network, answers at once', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    expect(await getAccessToken()).toBe('garde');
    expect(await getUserID()).toBe('u1');
    expect(getSession).not.toHaveBeenCalled();
  });

  it('signed out is signed out', async () => {
    session(null);
    localStorage.clear();
    expect(await getAccessToken()).toBeNull();
    expect(await getUserID()).toBeNull();
  });
});
