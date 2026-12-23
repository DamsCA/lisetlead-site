import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup, act } from '@testing-library/react';

vi.mock('@/utils/supabase', () => ({
  supabase: {
    auth: {
      onAuthStateChange: vi.fn(() => ({
        data: { subscription: { unsubscribe: vi.fn() } },
      })),
      refreshSession: vi.fn().mockResolvedValue(undefined),
      signOut: vi.fn().mockResolvedValue(undefined),
    },
  },
}));

vi.mock('posthog-js', () => ({
  default: { identify: vi.fn() },
}));

import { AuthProvider, useAuth } from '@/context/AuthContext';
import { supabase } from '@/utils/supabase';

describe('AuthContext memoization', () => {
  beforeEach(() => {
    if (typeof window !== 'undefined') {
      window.localStorage.clear();
    }
  });

  afterEach(() => {
    cleanup();
  });

  test('returns the same context value reference when parent re-renders without state change', () => {
    const captured: ReturnType<typeof useAuth>[] = [];

    function Probe() {
      const value = useAuth();
      captured.push(value);
      return null;
    }

    function Wrapper({ tick }: { tick: number }) {
      // The tick prop forces a parent re-render but does not change AuthProvider state
      return (
        <AuthProvider>
          <span data-tick={tick} />
          <Probe />
        </AuthProvider>
      );
    }

    const { rerender } = render(<Wrapper tick={0} />);
    act(() => {
      rerender(<Wrapper tick={1} />);
    });
    act(() => {
      rerender(<Wrapper tick={2} />);
    });

    // Probe captures one value per render. We expect at least 3 captures.
    expect(captured.length).toBeGreaterThanOrEqual(3);

    // The first capture happens during initial mount (state may settle async),
    // but subsequent captures from parent-only re-renders should reuse the same
    // memoized context value reference. If login/logout/refresh are not stable
    // (no useCallback), useMemo's deps change every render and produce a fresh
    // object each time — this assertion catches that regression.
    const firstStable = captured[captured.length - 2]!;
    const secondStable = captured[captured.length - 1]!;
    expect(secondStable).toBe(firstStable);
  });

  test('login/logout/refresh callbacks are stable across re-renders', () => {
    const captured: ReturnType<typeof useAuth>[] = [];

    function Probe() {
      const value = useAuth();
      captured.push(value);
      return null;
    }

    function Wrapper({ tick }: { tick: number }) {
      return (
        <AuthProvider>
          <span data-tick={tick} />
          <Probe />
        </AuthProvider>
      );
    }

    const { rerender } = render(<Wrapper tick={0} />);
    act(() => {
      rerender(<Wrapper tick={1} />);
    });

    const last = captured[captured.length - 1]!;
    const prev = captured[captured.length - 2]!;
    expect(last.login).toBe(prev.login);
    expect(last.logout).toBe(prev.logout);
    expect(last.refresh).toBe(prev.refresh);
  });
});

describe('« no session »', () => {
  const CLE = 'sb-essai-auth-token';
  let dire: (evenement: string, session: unknown) => void = () => {};
  let vu: ReturnType<typeof useAuth> | null = null;
  const Temoin = () => {
    vu = useAuth();
    return null;
  };

  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem('token', 'jeton');
    window.localStorage.setItem('user', JSON.stringify({ id: 'u1' }));
    vi.mocked(supabase.auth.onAuthStateChange).mockImplementation(((f: typeof dire) => {
      dire = f;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    }) as never);
    render(
      <AuthProvider>
        <Temoin />
      </AuthProvider>,
    );
  });
  afterEach(cleanup);

  test('without a network to renew it, the reader stays signed in', () => {
    window.localStorage.setItem(CLE, '{}');
    act(() => dire('INITIAL_SESSION', null));
    expect(vu!.token).toBe('jeton');
    expect(vu!.user?.id).toBe('u1');
    expect(window.localStorage.getItem('token')).toBe('jeton');
  });

  test('signing out without a network signs out for good', async () => {
    window.localStorage.setItem(CLE, '{}');
    await act(async () => {
      await vu!.logout();
    });
    expect(vu!.token).toBeNull();
    expect(window.localStorage.getItem(CLE)).toBeNull();
    expect(window.localStorage.getItem('token')).toBeNull();
  });

  test('signs out at once, whatever time Supabase takes', async () => {
    vi.useFakeTimers();
    window.localStorage.setItem(CLE, '{}');
    vi.mocked(supabase.auth.signOut).mockReturnValueOnce(new Promise(() => {}) as never);
    let sorti = false;
    await act(async () => {
      void Promise.resolve(vu!.logout()).then(() => (sorti = true));
    });
    expect(vu!.token).toBeNull();
    expect(vu!.user).toBeNull();
    expect(window.localStorage.getItem('token')).toBeNull();
    // The page that asked for it does not wait half a minute to move on.
    await act(async () => void (await vi.advanceTimersByTimeAsync(3000)));
    expect(sorti).toBe(true);
    expect(window.localStorage.getItem(CLE)).toBeNull();
    vi.useRealTimers();
  });

  test('signed out, Supabase has forgotten it: so do we', () => {
    window.localStorage.setItem(`${CLE}-code-verifier`, 'x');
    act(() => dire('SIGNED_OUT', null));
    expect(vu!.token).toBeNull();
    expect(window.localStorage.getItem('token')).toBeNull();
    expect(window.localStorage.getItem('user')).toBeNull();
  });
});
