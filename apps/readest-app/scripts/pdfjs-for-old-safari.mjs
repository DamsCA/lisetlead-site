// The « legacy » build of pdf.js still holds a class static block in each of its two
// files, and Safari before iOS 16.4 refuses the whole file for it: no PDF opened there.
// Each block becomes a private static field: run at the same moment, with the same
// `this`. Run by `pnpm copy-pdfjs-js`, right after the files are copied.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const BLOCK = /\bstatic\{/;

/** Where the block opened just before `from` closes; strings and templates are skipped. */
const closing = (code, from) => {
  let depth = 1;
  let quote = '';
  for (let i = from; i < code.length; i++) {
    const c = code[i];
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = '';
    } else if (c === '"' || c === "'" || c === '`') quote = c;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return i;
  }
  throw new Error('a static block without an end');
};

for (const name of ['pdf.min.mjs', 'pdf.worker.min.mjs']) {
  const file = fileURLToPath(new URL(`../public/vendor/pdfjs/${name}`, import.meta.url));
  let code = readFileSync(file, 'utf8');
  let count = 0;
  for (let at = code.search(BLOCK); at >= 0; at = code.search(BLOCK)) {
    const start = at + 'static{'.length;
    const end = closing(code, start);
    const field = `static#staticBlock${count++}=(()=>{${code.slice(start, end)}})();`;
    code = code.slice(0, at) + field + code.slice(end + 1);
  }
  if (!count) continue;
  writeFileSync(file, code);
  execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' });
}
