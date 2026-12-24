# Chaque navigateur dans la boite ou Playwright l'a livre a l'epoque.
set -uo pipefail; mkdir -p sortie; chmod 777 sortie
for v in 1.20.2:focal 1.25.2:focal 1.40.1:jammy; do
  n=${v%:*}; echo "######## Playwright $n"
  docker run --rm --network host --ipc host -e BASE="$BASE" -e NOM="pw-$n" -e PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 -v "$PWD:/essai" -w /essai "mcr.microsoft.com/playwright:v$n-${v#*:}" \
    bash -c "mkdir -p /tmp/t && cp vieux.mjs livre.epub /tmp/t && cd /tmp/t && npm init -y >/dev/null && npm i playwright@$n >/dev/null 2>&1 && ln -s /essai/sortie sortie && timeout 420 node vieux.mjs"
done 2>&1 | grep -vE '^(Unable|Digest|Status|v?[0-9.]+-|[0-9a-f]{12}:)' | tee sortie/recit.txt
