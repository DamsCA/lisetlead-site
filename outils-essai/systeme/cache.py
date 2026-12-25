# python3 cache.py <dossier du cache> <chemin> […] [-- <fonction> …] : le systeme de CE telephone connait-il cette bibliotheque ? C'est la recherche que fait dyld (« dylibsTrie »).
# Apres « -- » : la derniere bibliotheque connue donne-t-elle ces fonctions (sa liste « exports ») ?
import glob, struct, sys
d = sys.argv[1]
fichiers = [f for f in sorted(glob.glob(d + '/**/dyld_shared_cache_arm64*', recursive=True)) if not f.endswith(('.map', '.symbols', '.dylddata', '.a2s'))]
principal = min(fichiers, key=len)
zones = []
for f in fichiers:
    with open(f, 'rb') as h:
        t = h.read(0x400)
        if t[:7] != b'dyld_v1': continue
        o, n = struct.unpack_from('<2I', t, 0x10)
        h.seek(o); m = h.read(32 * n)
        for i in range(n):
            a, s, p = struct.unpack_from('<3Q', m, 32 * i)
            zones.append((a, s, p, f))
def lire(a, s):
    for z, t, p, f in zones:
        if z <= a < z + t:
            with open(f, 'rb') as h:
                h.seek(p + a - z); return h.read(s)
    raise SystemExit('adresse hors du cache : %x' % a)
with open(principal, 'rb') as h: tete = h.read(0x400)
adresse, taille = struct.unpack_from('<2Q', tete, 0x108)
arbre = lire(adresse, taille)
io, ic = struct.unpack_from('<2I', tete, 0x1C0)
print(principal.split('/')[-1], '|', len(fichiers), 'fichiers |', ic, 'bibliotheques | arbre', taille, 'octets')
def uleb(arbre, o):
    r = s = 0
    while True:
        c = arbre[o]; o += 1; r |= (c & 127) << s; s += 7
        if c < 128: return r, o
def chercher(arbre, nom):
    o, reste = 0, nom.encode()
    while True:
        t, p = uleb(arbre, o)
        if not reste: return uleb(arbre, p)[0] if t else None
        p += t; n = arbre[p]; p += 1; suite = None
        for _ in range(n):
            f = arbre.index(b'\0', p); bout = arbre[p:f]; vers, p = uleb(arbre, f + 1)
            if bout and reste.startswith(bout): suite = (vers, reste[len(bout):])
        if not suite: return None
        o, reste = suite
def image(i):
    with open(principal, 'rb') as h:
        h.seek(io + 32 * i); p = struct.unpack('<3Q2I', h.read(32))[3]
        h.seek(p); return h.read(300).split(b'\0')[0].decode()
def exports(i):
    with open(principal, 'rb') as h:
        h.seek(io + 32 * i); base = struct.unpack('<Q', h.read(8))[0]
    n, t = struct.unpack_from('<2I', lire(base, 32), 16); c = lire(base + 32, t); o = 0; ou = None
    for _ in range(n):
        cmd, long = struct.unpack_from('<2I', c, o)
        if cmd == 0x19 and c[o + 8:o + 24].rstrip(b'\0') == b'__LINKEDIT': va, _, debut, _ = struct.unpack_from('<4Q', c, o + 24)
        if cmd == 0x80000033: ou = struct.unpack_from('<2I', c, o + 8)
        if cmd in (0x22, 0x80000022) and not ou: ou = struct.unpack_from('<2I', c, o + 40)
        o += long
    return lire(va + ou[0] - debut, ou[1])
noms = sys.argv[2:]; j = noms.index('--') if '--' in noms else len(noms); vise = None
for nom in noms[:j]:
    i = chercher(arbre, nom); vise = i if vise is None else vise
    print('  ', nom, ':', 'ABSENTE' if i is None else 'connue -> ' + image(i))
if noms[j + 1:] and vise is not None:
    e = exports(vise)
    for nom in noms[j + 1:]: print('  ', nom[:60] + '…', ':', 'ABSENTE de ' if chercher(e, nom) is None else 'donnee par ', image(vise))
