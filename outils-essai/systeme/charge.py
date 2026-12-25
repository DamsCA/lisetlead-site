# python3 charge.py <dossier du cache> <besoins.json> […] : le systeme de CE vrai telephone a-t-il tout ce que l'appli exige pour s'ouvrir ? Memes recherches que dyld, y compris les bibliotheques qui en redonnent d'autres.
import glob, json, mmap, struct, sys
sys.setrecursionlimit(5000)
fichiers = [f for f in sorted(glob.glob(sys.argv[1] + '/**/dyld_shared_cache_arm64*', recursive=True)) if not f.endswith(('.map', '.symbols', '.a2s', '.atlas'))]
principal = min(fichiers, key=len); zones = []
for f in fichiers:
    with open(f, 'rb') as h: m = mmap.mmap(h.fileno(), 0, access=mmap.ACCESS_READ)
    if m[:7] != b'dyld_v1': continue
    if f == principal: tete = m
    o, n = struct.unpack_from('<2I', m, 0x10); zones += [struct.unpack_from('<3Q', m, o + 32 * i) + (m,) for i in range(n)]
def lire(a, s):
    for z, t, p, m in zones:
        if z <= a < z + t: return m[p + a - z:p + a - z + s]
    raise SystemExit('adresse hors du cache : %x' % a)
def uleb(t, o):
    r = s = 0
    while True:
        c = t[o]; o += 1; r |= (c & 127) << s; s += 7
        if c < 128: return r, o
def chercher(t, nom):  # rend la fin de la branche (octets), ou None
    o, reste = 0, nom.encode('latin1')
    while t:
        z, p = uleb(t, o)
        if not reste: return t[p:p + z] if z else None
        p += z; n = t[p]; p += 1; suite = None
        for _ in range(n):
            f = t.index(b'\0', p); bout = t[p:f]; vers, p = uleb(t, f + 1)
            if bout and reste.startswith(bout): suite = (vers, reste[len(bout):])
        if not suite: return None
        o, reste = suite
arbre = lire(*struct.unpack_from('<2Q', tete, 0x108)); io, ic = struct.unpack_from('<2I', tete, 0x1C0); memo = {}
def numero(chemin):
    t = chercher(arbre, chemin); return None if t is None else uleb(t, 0)[0]
def nom_de(i):
    p = struct.unpack_from('<I', tete, io + 32 * i + 24)[0]; return tete[p:tete.find(b'\0', p)].decode()
def image(i):  # sa liste de fonctions, et les bibliotheques dont elle depend
    if i in memo: return memo[i]
    base = struct.unpack_from('<Q', tete, io + 32 * i)[0]; n, t = struct.unpack_from('<2I', lire(base, 32), 16); c = lire(base + 32, t); o = 0; ou = None; dep = []
    for _ in range(n):
        cmd, long = struct.unpack_from('<2I', c, o); k = cmd & 0x7fffffff
        if k == 0x19 and c[o + 8:o + 24].rstrip(b'\0') == b'__LINKEDIT': va, _, debut, _ = struct.unpack_from('<4Q', c, o + 24)
        if k == 0x33: ou = struct.unpack_from('<2I', c, o + 8)
        if k == 0x22 and not ou: ou = struct.unpack_from('<2I', c, o + 40)
        if k in (0xc, 0x18, 0x1f, 0x23): s = struct.unpack_from('<I', c, o + 8)[0]; dep.append((c[o + s:o + long].split(b'\0')[0].decode(), k == 0x1f))
        o += long
    memo[i] = (lire(va + ou[0] - debut, ou[1]) if ou and ou[1] else b'', dep); return memo[i]
def donne(i, nom, vus):
    if i is None or (i, nom) in vus: return False
    vus.add((i, nom)); t, dep = image(i); f = chercher(t, nom)
    if f is not None:
        drapeau, p = uleb(f, 0)
        if not drapeau & 8: return True
        rang, p = uleb(f, p); autre = f[p:f.index(b'\0', p)].decode('latin1') or nom
        return donne(numero(dep[rang - 1][0]), autre, vus)
    return any(donne(numero(c), nom, vus) for c, redonnee in dep if redonnee)
print(principal.split('/')[-1], ':', ic, 'bibliotheques')
for j in sys.argv[2:]:
    b = json.load(open(j)); L = b['libs']; exig = [c for c, f in L if not f]; abs_l = [c for c in exig if numero(c) is None]; abs_f = []; n = hors = 0
    for nom, rang, faible in b['fonctions']:
        if faible or (0 < rang <= len(L) and L[rang - 1][1]): continue
        n += 1
        if 0 < rang <= len(L): ok = donne(numero(L[rang - 1][0]), nom, set())
        else: hors += 1; ok = any(donne(numero(c), nom, set()) for c, _ in L)  # « cherche partout » (C++)
        if not ok: abs_f.append((nom, L[rang - 1][0] if 0 < rang <= len(L) else 'partout'))
    print(f"### {b['appli']} : {'TOUT EST LA' if not abs_l and not abs_f else 'IL MANQUE QUELQUE CHOSE'} | {len(exig)} bibliotheques exigees, absentes : {abs_l} | {n} fonctions exigees (dont {hors} cherchees partout), absentes : {len(abs_f)} {abs_f[:12]}")
print('controle (doit etre faux, vrai, faux) :', numero('/usr/lib/libPasExistante.dylib') is not None, donne(numero('/usr/lib/libSystem.B.dylib'), '_malloc', set()), donne(numero('/usr/lib/libSystem.B.dylib'), '_fonctionQuiNExistePas', set()))
