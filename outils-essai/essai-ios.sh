set -uo pipefail
mkdir -p sortie
id=$(xcrun simctl list devices available -j | python3 -c "
import json,sys
d=json.load(sys.stdin)['devices']
l=[(k,x) for k in d if 'iOS' in k for x in d[k] if x['name'].startswith('iPhone')]
l.sort(key=lambda t:t[0]); print(l[-1][0], l[-1][1]['name'], file=sys.stderr); print(l[-1][1]['udid'])")
xcrun simctl bootstatus "$id" -b | tail -1
xcrun simctl install "$id" appli.app || exit 1
xcrun simctl spawn "$id" log stream --style compact --predicate 'eventMessage CONTAINS "ESSAI-RAPPEL"' > sortie/journal.txt 2>&1 &
flux=$!
xcrun simctl spawn "$id" log stream --level info --style compact --predicate '(process == "usernotificationsd" OR process == "SpringBoard") AND eventMessage CONTAINS "lisetlead" AND (eventMessage CONTAINS[c] "notif" OR eventMessage CONTAINS[c] "reading-reminder" OR eventMessage CONTAINS[c] "banner" OR eventMessage CONTAINS[c] "visibility")' > sortie/systeme.txt 2>&1 &
flux2=$!
# Des photos prises par le Mac, 3, 6, 9 et 12 secondes apres chaque minute.
( while true; do n=$(date +%S); case $n in 03|06|09|12) xcrun simctl io "$id" screenshot "sortie/ecran-$(date +%H-%M-%S).png" >/dev/null 2>&1;; esac; sleep 0.5; done ) &
photos=$!
(cd outils-essai/ios && xcodegen generate)
xcodebuild test -project outils-essai/ios/Essai.xcodeproj -scheme EssaiUI -only-testing:"EssaiUI/Essai/$1" \
  -destination "id=$id" -resultBundlePath /tmp/Essai.xcresult 2>&1 | tee sortie/xcodebuild.txt | grep -E "error:|Test Case|\*\* TEST|XCTAssert"
r=${PIPESTATUS[0]}
kill $flux $flux2 $photos
echo "== ce qu'iOS a emis"; grep -E "Posting notification id" sortie/systeme.txt | cut -c1-24,100-330
grep -v 'stderr' sortie/journal.txt | cut -c1-330
cp /tmp/essai-*.png sortie/ 2>/dev/null
find ~/Library/Developer/CoreSimulator/Devices/"$id"/data/tmp ~/Library/Developer/CoreSimulator/Devices/"$id"/data/Containers -name 'essai-*.png' -exec cp {} sortie/ \; 2>/dev/null
ls -la sortie
exit $r
