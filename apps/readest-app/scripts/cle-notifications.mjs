// Makes the site's key for the notifications (VAPID, libs/ouiread/webpush.ts) and
// hands it straight to Cloudflare, so that nobody ever sees the secret half:
//
//   node scripts/cle-notifications.mjs | npx wrangler secret put VAPID_JWK
//
// The secret goes out on stdout only, into the pipe. Only the public half is
// shown (on stderr), and it is public anyway: the site gives it to browsers.
// Run it once. A new key cuts off every browser already subscribed (they would
// have to turn the reminders on again).

const paire = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
  'sign',
  'verify',
]);
const jwk = await crypto.subtle.exportKey('jwk', paire.privateKey);
const publique = Buffer.from(await crypto.subtle.exportKey('raw', paire.publicKey)).toString(
  'base64url',
);

if (process.stdout.isTTY) {
  console.error('Refusé : la clé secrète s’afficherait à l’écran.');
  console.error('Lancez : node scripts/cle-notifications.mjs | npx wrangler secret put VAPID_JWK');
  process.exit(1);
}
process.stdout.write(JSON.stringify({ kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, d: jwk.d }));
console.error(`Clé publique (visible par tous, normal) : ${publique}`);
