# Dans le vrai Safari d'un iPhone simulé : la fenêtre d'accueil sur la vraie version du site, photos et film (servir.sh doit tourner).
set -uo pipefail; mkdir -p sortie/iphone; S="$PWD/sortie/iphone"; B=http://localhost:3000
id=$(xcrun simctl list devices available -j | python3 -c "
import json,sys
d=json.load(sys.stdin)['devices']; c=[(r,x) for r in d for x in d[r] if 'iOS' in r and x['name'] in ('iPhone 16','iPhone 17','iPhone 16 Pro')]
c.sort(key=lambda t:[int(n) for n in t[0].split('iOS-')[1].split('-')]); r,x=c[-1]; print(x['udid']); print(x['name'],r,file=sys.stderr)")
photo() { xcrun simctl io "$id" screenshot "$S/$1.png" >/dev/null 2>&1; }
if [ "${SEULS:-}" != gestes ]; then # SEULS=gestes : sans les photos ni le film, seulement les touches.
xcrun simctl openurl "$id" "$B/appli"; sleep 22; photo 0-safari-reveille
xcrun simctl openurl "$id" "$B/?v=2"
xcrun simctl io "$id" recordVideo --codec h264 --force "$S/accueil.mp4" & film=$!; for i in 01 02 03 04 05 06 08 10 12 14 16; do sleep 1; photo "1-accueil-$i"; done; sleep 6; photo 1-accueil-site-pret; kill -INT $film; wait $film
avconvert --source "$S/accueil.mp4" --output "$S/accueil-petit.mp4" --preset Preset960x540 --replace > /dev/null 2>&1; rm -f "$S/accueil.mp4"
xcrun simctl openurl "$id" "$B/?n=iphoneTikTok"; sleep 12; photo 2-tiktok
xcrun simctl openurl "$id" "$B/?site=1"; sleep 12; photo 3-sur-le-site
fi
sudo safaridriver --enable 2>/dev/null || true; IPHONE="$id" node safari.mjs; gestes=$?
curl -s "$B/__compteurs" | python3 -c "
import json,sys
c=json.load(sys.stdin); print(' '.join(x['e']+x['p'] for x in c)); e=[x for x in c if x['e']=='erreur_js']; print('erreurs', e); v=sum(x['e']=='invitation_vue' for x in c); print('fenêtre vue', v, 'fois'); sys.exit(1 if e or v<3 else 0)" && exit $gestes
