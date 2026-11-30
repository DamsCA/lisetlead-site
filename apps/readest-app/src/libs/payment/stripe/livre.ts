import type Stripe from 'stripe';
import { COMPLETED_PAYMENT_STATUSES } from '@/types/payment';
import { createSupabaseAdminClient } from '@/utils/supabase';
import { getStripe } from './server';

// One book of the Lis et Lead library bought on its own, for good (owner's « Oui
// prépare », 30 Nov 2026: a test of selling our translations one at a time, next
// to Plus, which keeps every book). The price lives in Stripe, like Plus: one
// product tagged metadata achat=livre with one active one-time price. Until that
// product exists, nothing is sold and the site shows no such offer.

export interface PrixLivre {
  priceId: string;
  montant: number;
  devise: string;
}

/** The one-time price of a single book, or null while none is set in Stripe. */
export const prixLivre = async (): Promise<PrixLivre | null> => {
  const { data } = await getStripe().prices.list({
    active: true,
    type: 'one_time',
    limit: 100,
    expand: ['data.product'],
  });
  const prix = data.find((p) => {
    const produit = p.product as Stripe.Product;
    return produit.active === true && produit.metadata?.['achat'] === 'livre';
  });
  if (!prix || typeof prix.unit_amount !== 'number') return null;
  return { priceId: prix.id, montant: prix.unit_amount, devise: prix.currency };
};

/** The library books a reader bought one at a time (paid, never a pending payment). */
export const livresAchetes = async (userId: string): Promise<string[]> => {
  const { data, error } = await createSupabaseAdminClient()
    .from('payments')
    .select('metadata')
    .eq('user_id', userId)
    .in('status', COMPLETED_PAYMENT_STATUSES)
    .not('metadata->>livre', 'is', null);
  if (error || !data) return [];
  const ids = data
    .map((p) => (p.metadata as Record<string, unknown> | null)?.['livre'])
    .filter((id): id is string => typeof id === 'string');
  return [...new Set(ids)];
};

export const livreAchete = async (userId: string, id: string) =>
  (await livresAchetes(userId)).includes(id);
