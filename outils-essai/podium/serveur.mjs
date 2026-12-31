// lisetlead.com vu par le telephone simule : la story d'essai (pseudos inventes) et les ecrans pas encore publies ; le reste est lu sur le vrai site. Rien n'est compte dans l'audience.
import dns from 'node:dns';
import fs from 'node:fs';
import https from 'node:https';
const [, , paquet, journal] = process.argv;
const lire = (n) => fs.readFileSync(new URL(n, import.meta.url));
// Une gagnante, puis (une fois « autre » pose) un lecteur qui n'a rien gagne.
const bilan = () => lire(fs.existsSync('autre') ? './bilan-2.json' : './bilan.json');
const r = new dns.promises.Resolver(); r.setServers(['1.1.1.1', '8.8.8.8']);
const [ip] = await r.resolve4('lisetlead.com');
const noter = (l) => fs.appendFileSync(journal, `${new Date().toISOString().slice(11, 19)} ${l}\n`);
https.createServer({ key: fs.readFileSync('s.key'), cert: fs.readFileSync('s.pem') }, (q, s) => {
  const u = new URL(q.url, 'https://lisetlead.com'), nom = u.pathname;
  const rep = (code, corps = '', type = 'application/json') => {
    noter(`${q.method} ${nom} ${code}`);
    s.writeHead(code, { 'access-control-allow-origin': q.headers.origin || '*', 'access-control-allow-headers': 'Authorization, Content-Type, *', 'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS', 'content-type': type });
    s.end(corps);
  };
  if (q.method === 'OPTIONS') return rep(200);
  if (nom.startsWith('/api/stats')) return rep(204);
  if (nom === '/api/defi/bilan') return rep(200, bilan());
  if (nom === '/ecrans/1/ios.json') return rep(200, fs.readFileSync(`${paquet}/ios.json`));
  if (/^\/ecrans\/1\/ios-\d+\.zip$/.test(nom)) return rep(200, fs.readFileSync(`${paquet}/${nom.split('/').pop()}`), 'application/zip');
  if (q.method !== 'GET') return rep(204);
  const d = https.request({ host: ip, servername: 'lisetlead.com', path: q.url, headers: { ...q.headers, host: 'lisetlead.com', 'user-agent': 'lel-verif' } }, (x) => { noter(`GET ${nom} ${x.statusCode} (vrai site)`); s.writeHead(x.statusCode, x.headers); x.pipe(s); });
  d.on('error', (e) => rep(502, String(e))); d.end();
}).listen(443, '::', () => noter(`pret, vrai site : ${ip}`));
