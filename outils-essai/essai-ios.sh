set -uo pipefail
mkdir -p sortie
id=$(xcrun simctl list devices available -j | python3 -c "
import json,sys
d=json.load(sys.stdin)['devices']
l=[(k,x) for k in d if 'iOS' in k for x in d[k] if x['name'].startswith('iPhone')]
l.sort(key=lambda t:t[0]); print(l[-1][0], l[-1][1]['name'], file=sys.stderr); print(l[-1][1]['udid'])")
xcrun simctl bootstatus "$id" -b | tail -1
xcrun simctl install "$id" appli.app || exit 1
(cd outils-essai/ios && xcodegen generate)
xcodebuild test -project outils-essai/ios/Essai.xcodeproj -scheme EssaiUI \
  -destination "id=$id" -resultBundlePath sortie/Essai.xcresult 2>&1 | tee sortie/xcodebuild.txt | grep -E "error:|Test Case|\*\* TEST|XCTAssert"
r=${PIPESTATUS[0]}
xcrun simctl spawn "$id" log show --last 25m --style compact --predicate 'eventMessage CONTAINS "ESSAI-RAPPEL"' > sortie/journal.txt
cat sortie/journal.txt
find ~/Library/Developer/CoreSimulator/Devices/"$id" /tmp /private/tmp -name 'essai-*.png' -exec cp {} sortie/ \; 2>/dev/null
ls -la sortie; rm -rf sortie/Essai.xcresult
exit $r
