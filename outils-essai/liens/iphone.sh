# Dans le vrai Safari d'un iPhone simulé : photos et film des deux pages.
set -uo pipefail; mkdir -p sortie; S="$PWD/sortie"
node serveur.mjs 8000 > "$S/serveur.txt" 2>&1 & sleep 2
xcrun simctl list runtimes available | grep iOS
id=$(xcrun simctl list devices available -j | python3 -c "
import json,sys
d=json.load(sys.stdin)['devices']; c=[(r,x) for r in d for x in d[r] if 'iOS' in r and x['name'] in ('iPhone 16','iPhone 17','iPhone 16 Pro')]
c.sort(key=lambda t:[int(n) for n in t[0].split('iOS-')[1].split('-')]); r,x=c[-1]; print(x['udid']); print(x['name'],r,file=sys.stderr)")
xcrun simctl boot "$id"; xcrun simctl bootstatus "$id" -b | tail -1
photo() { xcrun simctl io "$id" screenshot "$S/$1.png" >/dev/null 2>&1; }
xcrun simctl openurl "$id" "http://localhost:8000/liens?n=iphoneTikTok"; sleep 25; photo 0-premiere-ouverture
xcrun simctl openurl "$id" "http://localhost:8000/liens?n=iphoneTikTok&v=2"; sleep 6
xcrun simctl io "$id" recordVideo --codec h264 --force "$S/liens.mp4" & film=$!; for i in 1 2 3 4 5 6 7 8; do sleep 1; photo "1-liens-$i"; done; sleep 5; kill -INT $film; wait $film
avconvert --source "$S/liens.mp4" --output "$S/liens-petit.mp4" --preset Preset960x540 --replace > /dev/null 2>&1; rm -f "$S/liens.mp4"
xcrun simctl openurl "$id" "http://localhost:8000/appli"; sleep 9; photo 2-appli
xcrun simctl openurl "$id" "http://localhost:8000/liens?n=iphoneTikTok&t=2027-01-05"; sleep 9; photo 3-janvier
cat "$S/serveur.txt"; grep -c "compté vue" "$S/serveur.txt"; ls -la "$S"; ! grep -q erreur_js "$S/serveur.txt"
