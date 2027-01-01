import { cleanup, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/environment', () => ({ ourApiUrl: (u: string) => `https://x${u}` }));
vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => (t: string) => t }));
vi.mock('@/context/EnvContext', () => ({ useEnv: () => ({ appService: null }) }));

import AccountActions from '@/app/user/components/AccountActions';
import { useMoisGagne } from '@/hooks/useMoisGagne';

// On the account page, a month of Plus won at the reading challenge says when it ends,
// and there is no subscription to manage.

const repond = (corps: unknown, statut = 200) => {
  const f = vi.fn(async () => Response.json(corps, { status: statut }));
  vi.stubGlobal('fetch', f);
  return f;
};
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('useMoisGagne', () => {
  it('asks for a reader who has Plus, with their token', async () => {
    const f = repond({ fin: '2027-03-01' });
    const { result } = renderHook(() => useMoisGagne('jeton', true));
    await waitFor(() => expect(result.current).toBe('2027-03-01'));
    expect(f).toHaveBeenCalledWith(
      'https://x/api/defi/bilan/mois',
      expect.objectContaining({ headers: { Authorization: 'Bearer jeton' } }),
    );
  });

  it('asks nothing for the others, and stays silent when the server fails', async () => {
    const f = repond({ error: 'x' }, 503);
    expect(renderHook(() => useMoisGagne('jeton', false)).result.current).toBeNull();
    expect(renderHook(() => useMoisGagne(null, true)).result.current).toBeNull();
    expect(f).not.toHaveBeenCalled();
    const { result } = renderHook(() => useMoisGagne('jeton', true));
    await waitFor(() => expect(f).toHaveBeenCalled());
    expect(result.current).toBeNull();
  });
});

describe('AccountActions', () => {
  const gestes = {
    userPlan: 'plus' as const,
    iapAvailable: false,
    onLogout: vi.fn(),
    onResetPassword: vi.fn(),
    onUpdateEmail: vi.fn(),
    onConfirmDelete: vi.fn(),
  };
  it('offers to manage a subscription only when there is one', () => {
    render(<AccountActions {...gestes} />);
    expect(screen.queryByText('Manage Subscription')).toBeNull();
    cleanup();
    render(<AccountActions {...gestes} onManageSubscription={vi.fn()} />);
    expect(screen.getByText('Manage Subscription')).toBeTruthy();
  });
});
