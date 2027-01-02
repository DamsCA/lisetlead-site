'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { demanderLivresOfferts } from '@/utils/livresOfferts';

/** The three welcome books, as soon as the account exists and wherever the reader is.
 * They used to wait for the library, and an account made in the guided month of the
 * apps stayed without any (1 Jan 2027). Shows nothing. */
export default function LivresOfferts() {
  const { user, token } = useAuth();
  const page = usePathname();
  const compte = user?.id;
  useEffect(() => {
    if (compte && token && page) void demanderLivresOfferts(compte, token, page);
  }, [compte, token, page]);
  return null;
}
