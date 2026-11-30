// Supabase answers 1,000 rows at most per request, whatever .limit() asks for
// (audit of 30 Nov 2026: /stats and the reminders counted wrong past 1,000).
// A query that may return more is read page by page with .range(); it must be
// ordered on columns that give every row one place, or a page may repeat or
// skip rows.

export const TAILLE_PAGE = 1000;

type Reponse<T> = { data: T[] | null; error: { message: string } | null };

/**
 * Every row of a query, page after page. `page(de, a)` builds the query with
 * `.range(de, a)`. Stops at the first short page, or after `pagesMax` pages.
 * Throws on a database error.
 */
export const toutesLesLignes = async <T>(
  page: (de: number, a: number) => PromiseLike<Reponse<T>>,
  pagesMax = 50,
): Promise<T[]> => {
  const lignes: T[] = [];
  for (let n = 0; n < pagesMax; n++) {
    const de = n * TAILLE_PAGE;
    const { data, error } = await page(de, de + TAILLE_PAGE - 1);
    if (error) throw new Error(error.message);
    lignes.push(...(data ?? []));
    if (!data || data.length < TAILLE_PAGE) break;
  }
  return lignes;
};
