#!/usr/bin/env bash
# bash servir.sh <dossier contenant .open-next> : sert la vraie version du site sur http://localhost:3000 (Linux ou Mac).
# Rien ne part vers lisetlead.com : les compteurs s'arrêtent au mandataire (mandataire.mjs), qui les note.
set -euo pipefail
ICI="$(cd "$(dirname "$0")" && pwd)"; cd "$1"
# Comme deploy-ouiread-from-ci.sh : les chemins de la machine qui a fabriqué, rendus relatifs.
node -e '
const fs = require("fs"); const f = ".open-next/server-functions/default/apps/readest-app/handler.mjs";
const re = /"\/home\/runner\/work\/[^"]*?\/apps\/readest-app\/\.open-next\/server-functions\/default\//g;
const s = fs.readFileSync(f, "utf8"); console.log("chemins rendus relatifs :", (s.match(re) || []).length); fs.writeFileSync(f, s.replace(re, "\"../../"));
// Sans les domaines (sinon il se croit lisetlead.com), ni la traduction par IA (elle demande une connexion).
let t = fs.readFileSync(".open-next/wrangler.origine.toml", "utf8");
t = t.replace(/^routes = \[[\s\S]*?^\]\n/m, "").replace(/^\[ai\]\nbinding = .*\n/m, "").replace(/^API_BASE_URL = .*$/m, "API_BASE_URL = \"http://localhost:3000\"");
if (/custom_domain|^\[ai\]/m.test(t)) throw new Error("wrangler.toml a changé");
fs.writeFileSync("wrangler.toml", t);'
[ -d node_modules/wrangler ] || { npm init -y > /dev/null; npm i --no-audit --no-fund wrangler@4.85.0 > npm.txt 2>&1 || { tail -5 npm.txt; exit 1; }; }
export WRANGLER_SEND_METRICS=false CI=1
(nohup npx wrangler dev --port 8787 --ip 127.0.0.1 --show-interactive-dev-session=false > wrangler.txt 2>&1 &)
(nohup node "$ICI/mandataire.mjs" 3000 8787 > mandataire.txt 2>&1 &)
for i in $(seq 1 90); do c=$(curl -s -o /dev/null -w '%{http_code}' --max-time 20 http://localhost:3000/ || true); [ "$c" = 200 ] && break; sleep 1; done
echo "servi après $i essais : $c"; [ "$c" = 200 ] || { tail -40 wrangler.txt; tail -5 mandataire.txt; exit 1; }
for p in / /library /auth /appli /liens /defi /decouvrir /stats; do printf '%-12s %s  fenêtre dans la page : %s\n' "$p" "$(curl -s -o /tmp/p.html -w '%{http_code} %{size_download} o %{time_total}s' "http://localhost:3000$p")" "$(grep -c '__lelAccueil=' /tmp/p.html || true)"; done
