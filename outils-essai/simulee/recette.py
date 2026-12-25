# Tire la recette de la construction App Store (la version exacte du commit essaye) et la tourne vers le
# simulateur : meme code, memes reparations, memes reglages ; seuls changent le processeur vise (x86_64 pour
# un Mac Intel, arm64 pour les autres) et la signature. Ecrit recette.sh, a lancer a la racine du depot.
import re, subprocess, sys

numero, arch = sys.argv[1], sys.argv[2]
cible = {'x86_64': 'x86_64', 'arm64': 'aarch64-sim'}[arch]
s = subprocess.run(
    ['ruby', '-ryaml', '-e',
     'y=YAML.load_file(".github/workflows/build-ios-lisetlead.yml"); '
     'puts y["jobs"]["build"]["steps"].find{|s| s["name"]=="build the signed ipa"}["run"]'],
    capture_output=True, text=True, check=True).stdout
s = s.replace('${{ github.run_number }}', numero)
i = s.index('pnpm tauri ios build --export-method')
s = s[:i]
g = '(cd src-tauri/gen/apple && xcodegen generate --spec project.yml)'
assert s.count(g) == 1
s = s.replace(g, '''python3 - <<'SIMU'
import pathlib
f = pathlib.Path('src-tauri/gen/apple/project.yml'); y = f.read_text()
for a, b in (('ARCHS: [arm64]', 'ARCHS: [#ARCH]'), ('VALID_ARCHS: arm64', 'VALID_ARCHS: #ARCH')):
    assert y.count('        ' + a) == 1, a
    y = y.replace('        ' + a, '        ' + b)
ipl = '        INFOPLIST_FILE: Readest_iOS/Info.plist\\n'
assert y.count(ipl) == 1
y = y.replace(ipl, ipl + '        CODE_SIGN_IDENTITY: "-"\\n        CODE_SIGN_STYLE: Manual\\n        AD_HOC_CODE_SIGNING_ALLOWED: YES\\n')
f.write_text(y)
SIMU
''' + g)
# Tauri veut ensuite une archive, que le simulateur ne sait pas faire : l'appli est deja la, on s'arrete.
s = s.replace('#ARCH', arch)
s += f'pnpm tauri ios build --target {cible} --config src-tauri/lisetlead-ios.conf.json || echo "(pas d archive, c est voulu)"\n'
open('recette.sh', 'w').write(s)
print(s[-900:])
