'use client';

import {
  createContext,
  useState,
  useContext,
  useCallback,
  useMemo,
  ReactNode,
  useEffect,
} from 'react';
import { User } from '@supabase/supabase-js';
import { supabase } from '@/utils/supabase';
import posthog from 'posthog-js';
import { renvoyerAbonnement } from '@/utils/notifications';
import { retirerPush, suivrePush } from '@/utils/pushAppli';
import { reprendreRappel, suspendreRappel } from '@/utils/rappelAppli';

interface AuthContextType {
  token: string | null;
  user: User | null;
  login: (token: string, user: User) => void;
  logout: () => void;
  refresh: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

/** How long a page waits for Supabase to sign the reader out. */
const PATIENCE_SORTIE_MS = 3000;

/**
 * Supabase still holds a session on this device. It says « no session » both when
 * the reader is signed out, and when theirs is an hour old and there is no network
 * to renew it: only the first one signs them out here.
 */
const sessionsGardees = () =>
  Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i) ?? '').filter((cle) =>
    /^sb-.+-auth-token$/.test(cle),
  );

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [token, setToken] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('token');
    }
    return null;
  });
  const [user, setUser] = useState<User | null>(() => {
    if (typeof window !== 'undefined') {
      const userJson = localStorage.getItem('user');
      return userJson ? JSON.parse(userJson) : null;
    }
    return null;
  });

  useEffect(() => {
    const syncSession = (
      session: { access_token: string; refresh_token: string; user: User } | null,
    ) => {
      if (session) {
        console.log('Syncing session');
        const { access_token, refresh_token, user } = session;
        localStorage.setItem('token', access_token);
        localStorage.setItem('refresh_token', refresh_token);
        localStorage.setItem('user', JSON.stringify(user));
        posthog.identify(user.id);
        setToken(access_token);
        setUser(user);
      } else if (sessionsGardees().length === 0) {
        localStorage.removeItem('token');
        localStorage.removeItem('refresh_token');
        localStorage.removeItem('user');
        setToken(null);
        setUser(null);
      }
    };
    const refreshSession = async () => {
      try {
        await supabase.auth.refreshSession();
      } catch {
        syncSession(null);
      }
    };

    const { data: subscription } = supabase.auth.onAuthStateChange((evenement, session) => {
      syncSession(session);
      // A browser that takes the reading reminders gives them to the account
      // that just signed in (audit of 30 Nov 2026). Outside the callback: Supabase
      // must not be called from inside it.
      if (evenement === 'SIGNED_IN' && session) {
        const { access_token: jeton, user: compte } = session;
        setTimeout(() => void renvoyerAbonnement(jeton, compte.id), 0);
        void reprendreRappel().then(suivrePush);
      }
      if (evenement === 'SIGNED_OUT') void suspendreRappel();
    });

    refreshSession();
    return () => {
      subscription?.subscription.unsubscribe();
    };
  }, []);

  // setToken / setUser from useState are stable across renders, so the empty
  // deps array is correct. Wrapping in useCallback (and only including stable
  // refs in the deps) is what makes the useMemo below actually memoize the
  // context value — without this, login/logout/refresh would be recreated on
  // every render and the memo would always invalidate.
  const login = useCallback((newToken: string, newUser: User) => {
    console.log('Logging in');
    setToken(newToken);
    setUser(newUser);
    localStorage.setItem('token', newToken);
    localStorage.setItem('user', JSON.stringify(newUser));
  }, []);

  const logout = useCallback(async () => {
    console.log('Logging out');
    const oublier = () => {
      localStorage.removeItem('token');
      localStorage.removeItem('refresh_token');
      localStorage.removeItem('user');
      setToken(null);
      setUser(null);
    };
    const acces = localStorage.getItem('token');
    oublier();
    // Here too: without a network Supabase does not say SIGNED_OUT.
    void suspendreRappel();
    // While the session still proves whose phone it is.
    await Promise.race([
      retirerPush(acces).catch(() => {}),
      new Promise((r) => setTimeout(r, PATIENCE_SORTIE_MS)),
    ]);
    // It renews a session that is over by itself. Without a network, that takes it
    // half a minute: whoever waits for us goes on before.
    await Promise.race([
      supabase.auth.signOut().catch(() => {}),
      new Promise((r) => setTimeout(r, PATIENCE_SORTIE_MS)),
    ]);
    // Without a network it also keeps the session: the reader would be signed in
    // again at the next opening.
    sessionsGardees().forEach((cle) => localStorage.removeItem(cle));
    oublier();
  }, []);

  const refresh = useCallback(async () => {
    try {
      await supabase.auth.refreshSession();
    } catch {}
  }, []);

  const value = useMemo(
    () => ({ token, user, login, logout, refresh }),
    [token, user, login, logout, refresh],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};
