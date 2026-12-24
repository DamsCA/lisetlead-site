import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import { join, relative, resolve } from 'path';

// An iPhone older than iOS 16.4 refuses a whole script for one lookbehind in a
// regular expression: from 12 Oct to 24 Dec 2026 the reader page never loaded
// there. Only the server may use one. `pnpm check:lookbehind-regex` checks the
// same thing in what was built, libraries included.
const LOOKBEHIND = /\(\?<[=!]/;
const NOT_SENT = ['__tests__', join('app', 'api'), join('pages', 'api')];

const scripts = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return NOT_SENT.some((end) => path.endsWith(end)) ? [] : scripts(path);
    return /\.(?:tsx?|m?js)$/.test(entry.name) ? [path] : [];
  });

const withoutComments = (source: string) =>
  source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe('what the browser loads', () => {
  it('has no lookbehind regex, unreadable before iOS 16.4', () => {
    const src = resolve(process.cwd(), 'src');
    const all = scripts(src);
    expect(all.length).toBeGreaterThan(500);
    const refused = all.filter((path) =>
      LOOKBEHIND.test(withoutComments(readFileSync(path, 'utf8'))),
    );
    expect(refused.map((path) => relative(src, path))).toEqual([]);
  });
});
