// Letters and digits only, without accents: two pieces of text are the same
// whatever their spacing, quotes or apostrophes, which a reader's page may
// change. Shared by the server (our books' sentences, libs/ouiread/livresVoix)
// and the reader (our own translations, services/translators/ourTranslations).
export const squeeze = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
