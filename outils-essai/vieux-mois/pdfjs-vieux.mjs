// Chaque « static{…} » de pdf.js devient un champ prive, execute au meme moment.
import { readFileSync, writeFileSync } from 'node:fs';
for (const f of process.argv.slice(2)) {
  const s = readFileSync(f, 'utf8'); const d = s.search(/\bstatic\{/); if (d < 0) { console.log(f, 'rien'); continue; }
  let i = d + 7; const debut = i; let p = 1; let q = null;
  for (; p; i++) { const c = s[i]; if (q) { if (c === '\\') i++; else if (c === q) q = null; } else if (`"'\``.includes(c)) q = c; else if (c === '{') p++; else if (c === '}') p--; }
  const t = `${s.slice(0, d)}static#lel=(()=>{${s.slice(debut, i - 1)}})();${s.slice(i)}`;
  if (/\bstatic\{/.test(t)) throw new Error(`${f} : encore un bloc`);
  writeFileSync(f, t); console.log(f, 'adapte');
}
