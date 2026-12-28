import { jwtDecode } from 'jwt-decode';

// A premium voice the reader picked himself, refused by our server: its hours
// for the month are used, or he is signed out. The reading goes on with the
// standard voice, but his choice stays his (it was overwritten for good until
// 28 Dec 2026). So that every listening does not begin with the same refusal and
// the same message, the refusal is remembered until something can change it: a
// new month, or another account or plan.

const KEY = 'lel-voix-premium-refusee';

const month = () => new Date().toISOString().slice(0, 7);

/** Who asks for the voice: signed in or out, free or Plus. */
export const premiumAccount = () => {
  try {
    const token = localStorage.getItem('token');
    if (!token) return 'signed-out';
    const { sub, plan } = jwtDecode<{ sub?: string; plan?: string }>(token);
    return `${sub ?? ''}:${plan ?? 'free'}`;
  } catch {
    return 'signed-out';
  }
};

export const rememberPremiumRefusal = (account: string) => {
  try {
    localStorage.setItem(KEY, JSON.stringify({ month: month(), account }));
  } catch {
    // Private mode: the next listening asks again, nothing else.
  }
};

export const forgetPremiumRefusal = () => {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing was remembered.
  }
};

export const isPremiumRefused = (account: string): boolean => {
  try {
    const refusal = JSON.parse(localStorage.getItem(KEY) || 'null');
    return refusal?.month === month() && refusal?.account === account;
  } catch {
    return false;
  }
};
