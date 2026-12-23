# AAB -> APK installable (arm64), signe avec la cle de debogage. Sans bundletool.
import sys,zipfile,subprocess,os
aab,out=sys.argv[1:3]; BT=os.environ['BT']+'/'
tmp=out+'.proto.apk'; bi=out+'.bin.apk'; al=out+'.al.apk'
zi=zipfile.ZipFile(aab)
with zipfile.ZipFile(tmp,'w') as zo:
    for i in zi.infolist():
        n=i.filename
        if not n.startswith('base/') or n.endswith('/'): continue
        r=n[5:]
        if r in('native.pb','assets.pb'): continue
        if r=='manifest/AndroidManifest.xml': r='AndroidManifest.xml'
        elif r.startswith('dex/'): r=r[4:]
        elif r.startswith('root/'): r=r[5:]
        if r.startswith('lib/') and not r.startswith('lib/arm64-v8a/'): continue
        st=r.startswith('lib/') or r.endswith(('.png','.webp','.jpg','.mp3','.arsc'))
        zo.writestr(zipfile.ZipInfo(r),zi.read(n),zipfile.ZIP_STORED if st else zipfile.ZIP_DEFLATED,compresslevel=1 if not st else None)
def run(*a): subprocess.run(a,check=True)
run(BT+'aapt2','convert','--output-format','binary','-o',bi,tmp)
run(BT+'zipalign','-f','-P','16','4',bi,al)
run(BT+'apksigner','sign','--ks',os.environ['KS'],'--ks-pass','pass:android','--out',out,al)
for f in(tmp,bi,al): os.remove(f)
print(out,os.path.getsize(out))
