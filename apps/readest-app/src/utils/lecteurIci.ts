/**
 * Who is signed in, from the phone's own copy: the session may wait half a minute for
 * the network. Null when nobody is.
 */
export const lecteurIci = (): string | null => {
  try {
    return (JSON.parse(localStorage.getItem('user') ?? '{}') as { id?: string }).id ?? null;
  } catch {
    return null;
  }
};
