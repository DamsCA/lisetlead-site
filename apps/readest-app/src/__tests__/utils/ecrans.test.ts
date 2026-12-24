import { describe, expect, it } from 'vitest';
import { dateDesEcrans } from '@/utils/ecrans';

describe('dateDesEcrans', () => {
  it("reads the minute the screens were built, in the reader's own time", () => {
    const attendu = new Intl.DateTimeFormat('fr', { dateStyle: 'medium', timeStyle: 'short' });
    expect(dateDesEcrans(2612240530)).toBe(attendu.format(Date.UTC(2026, 11, 24, 5, 30)));
  });
});
