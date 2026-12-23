# Repris tel quel de build-ios-lisetlead.yml : l'essai porte sur la meme appli.
import pathlib, plistlib, re
g = pathlib.Path('src-tauri/gen/apple')
# Lis et Lead's App ID and team; no Share extension.
y = (g / 'project.yml').read_text()
cut = y.index('  # Share-sheet extension')
y = y[:cut]
y = y.replace('      - target: ShareExtension\n        embed: true\n        codeSign: true\n', '')
y = y.replace('com.bilingify.readest', 'com.lisetlead.app').replace('J5W48D69VR', 'R6L44K62WH')
assert 'target: ShareExtension' not in y and '\n  ShareExtension:' not in y
assert 'bilingify' not in y and 'R6L44K62WH' in y
# Xcode 26.6 resolves $(TOOLCHAIN_DIR) to the Metal toolchain, so the
# Swift back-deploy libraries (swiftCompatibility56) were not found at
# link time (run 50732726739): also search the default toolchain.
sw5 = '$(TOOLCHAIN_DIR)/usr/lib/swift-5.0/$(PLATFORM_NAME)'
dflt = '$(DEVELOPER_DIR)/Toolchains/XcodeDefault.xctoolchain/usr/lib'
assert y.count(sw5) == 2
# iPhone only, like the Expo app: an iPad app needs iPad 13" screenshots
# before App Review (409 SCREENSHOT_REQUIRED.IPAD_13_PROFILE, 21 Dec 2026).
ipl = '        INFOPLIST_FILE: Readest_iOS/Info.plist\n'
assert y.count(ipl) == 1
y = y.replace(ipl, ipl + '        TARGETED_DEVICE_FAMILY: "1"\n')
y = y.replace(sw5, sw5 + f' {dflt}/swift/$(PLATFORM_NAME) {dflt}/swift-5.0/$(PLATFORM_NAME)')
# Sur un Mac Intel, le projet qui ne connait qu'arm64 n'a aucun simulateur.
import os
if os.environ.get('CIBLE') == 'x86_64':
    assert y.count('ARCHS: [arm64]') == 1 and y.count('VALID_ARCHS: arm64') == 1
    y = y.replace('VALID_ARCHS: arm64', 'VALID_ARCHS: x86_64').replace('ARCHS: [arm64]', 'ARCHS: [x86_64]')
(g / 'project.yml').write_text(y)
# Only Sign in with Apple (the App ID already has it, from the Expo app).
ent = {'com.apple.developer.applesignin': ['Default']}
(g / 'Readest_iOS' / 'Readest_iOS.entitlements').write_bytes(plistlib.dumps(ent))
# Name on the home screen, French, the lisetlead:// sign-in callback,
# and no encryption beyond HTTPS (no export compliance question).
p = pathlib.Path('src-tauri/Info-ios.plist')
info = plistlib.loads(p.read_bytes())
info['CFBundleDisplayName'] = 'Lis et Lead'
info['CFBundleDevelopmentRegion'] = 'fr'
info['CFBundleURLTypes'] = [{'CFBundleURLName': 'com.lisetlead.app', 'CFBundleURLSchemes': ['lisetlead']}]
info['ITSAppUsesNonExemptEncryption'] = False
# The voice goes on with the iPhone locked. Readest says it in a file it
# keeps out of git: 1.1.4 to 1.1.8 went out without it.
info['UIBackgroundModes'] = ['audio']
p.write_bytes(plistlib.dumps(info))
print(y[-400:])
