# python3 cache.py <dossier du cache> <chemin> […] : le systeme de CE telephone connait-il cette bibliotheque ? C'est la recherche que fait dyld (« dylibsTrie »).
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
def uleb(o):
    r = s = 0
    while True:
        c = arbre[o]; o += 1; r |= (c & 127) << s; s += 7
        if c < 128: return r, o
def chercher(nom):
    o, reste = 0, nom.encode()
    while True:
        t, p = uleb(o)
        if not reste: return uleb(p)[0] if t else None
        p += t; n = arbre[p]; p += 1; suite = None
        for _ in range(n):
            f = arbre.index(b'\0', p); bout = arbre[p:f]; vers, p = uleb(f + 1)
            if bout and reste.startswith(bout): suite = (vers, reste[len(bout):])
        if not suite: return None
        o, reste = suite
def image(i):
    with open(principal, 'rb') as h:
        h.seek(io + 32 * i); p = struct.unpack('<3Q2I', h.read(32))[3]
        h.seek(p); return h.read(300).split(b'\0')[0].decode()
for nom in sys.argv[2:]:
    i = chercher(nom)
    print('  ', nom, ':', 'ABSENTE' if i is None else 'connue -> ' + image(i))
