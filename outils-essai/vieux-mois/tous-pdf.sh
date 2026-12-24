# Un PDF, avec le lecteur livre par la bibliotheque, puis avec le lecteur adapte.
set -uo pipefail; mkdir -p sortie; chmod 777 sortie; A=${1:-}
for v in 1.20.2:focal 1.25.2:focal 1.40.1:jammy; do
  n=${v%:*}; echo "######## Playwright $n $A"
  docker run --rm --network host --ipc host -e BASE="$BASE" -e NOM="pw-$n$A" -e PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 -v "$PWD:/essai" -w /essai "mcr.microsoft.com/playwright:v$n-${v#*:}" \
    bash -c "mkdir -p /tmp/t && cp vieux-pdf.mjs vieux.pdf /tmp/t && cd /tmp/t && npm init -y >/dev/null && npm i playwright@$n >/dev/null 2>&1 && ln -s /essai/sortie sortie && timeout 240 node vieux-pdf.mjs"
done 2>&1 | grep -vE '^(Unable|Digest|Status|v?[0-9.]+-|[0-9a-f]{12}:)' | tee sortie/recit-pdf$A.txt
