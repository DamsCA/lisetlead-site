# retour.py <telephone> <mode...> : quitter l'appli pendant la lecture, y revenir, avec ou sans
# pause pendant l'absence. Que fait la voix au retour ?
import re, subprocess, sys, time, os
U, modes = sys.argv[1], sys.argv[2:]
S = '/tmp/saut'
APP = 'com.lisetlead.temoin'
def sim(*a, **k): return subprocess.run(['xcrun', 'simctl', *a], capture_output=True, text=True, **k)
def heure(t): h, m, s = t.split(':'); return int(h) * 3600 + int(m) * 60 + float(s)
def lignes(mode):
    try: return open(f'{S}/page-{mode}.txt', encoding='utf-8').read().split('\n')[:-1]
    except FileNotFoundError: return []
ETAT = re.compile(r'(\S+) (\w+)[^|]*\| ((?:(?:arret|lit)(?:/muet)?@[\d.]+ ?)+)')
def etat(l):
    """(heure, phase, [(lit, muet, seconde)...]) d'une ligne de la page."""
    m = ETAT.match(l)
    if not m: return None
    p = [(x.startswith('lit'), '/muet' in x, float(x.split('@')[1])) for x in m[3].split()]
    return heure(m[1]), m[2], p
def etats(l): return [e for e in map(etat, l) if e]
def dernier(mode):
    e = etats(lignes(mode)[-12:]); return e[-1] if e else None
def ordre(c): sim('spawn', U, 'notifyutil', '-p', f'{APP}.{c}')
def attendre(mode, quoi, duree):
    t = time.time()
    while time.time() - t < duree:
        e = dernier(mode)
        if e and quoi(e): return True
        time.sleep(.1)
    return False
entendus = lambda e: [i for i, (lit, muet, _) in enumerate(e[2]) if lit and not muet]
bilan = open(f'{S}/bilan.txt', 'a')
def dire(t): print(t, flush=True); bilan.write(t + '\n'); bilan.flush()
def avance(mode, quoi):
    """La voix entendue avance-t-elle vraiment ? Bloquee, son horloge reste au meme point."""
    a = dernier(mode); q = entendus(a) if a else []
    if not q: return
    d = a[2][q[0]][2]
    if not attendre(mode, lambda e: entendus(e) != q or abs(e[2][q[0]][2] - d) > .7, 5):
        dire(f'      VOIX BLOQUEE a {d} s, {quoi}')
for mode in modes:
    os.environ['SIMCTL_CHILD_MODE'] = mode
    sim('launch', '--terminate-running-process', U, APP)
    if mode.startswith('course'):
        charge = [subprocess.Popen(['yes'], stdout=subprocess.DEVNULL) for _ in range(6 if 'charge' in mode else 0)]
        t = time.time()
        while time.time() - t < 700 and not any('COURSE FINIE' in l for l in lignes(mode)[-40:]): time.sleep(3)
        for c in charge: c.kill()
        for l in lignes(mode):
            if 'COURSE' in l or 'BLOQUE' in l or 'apres pause' in l or 'ERREUR' in l or 'REFUS' in l: dire(f'{mode} {l}')
        sim('terminate', U, APP); time.sleep(2)
        continue
    if not attendre(mode, lambda e: e[1] == 'lecture' and entendus(e), 60): dire(f'{mode} : la voix ne part pas'); continue
    time.sleep(5)
    for essai in range(6 if 'avant' in mode else 10):
        pause = essai % 2 == 1
        # Partir a un moment qui change d'une fois a l'autre.
        time.sleep(1 + 2.3 * (essai % 4))
        n = len(lignes(mode)); sim('launch', U, 'com.apple.Preferences'); t = time.time()
        time.sleep(17 + 1.7 * (essai % 3))
        if pause: ordre('pause'); time.sleep(4)
        avant = dernier(mode); k = len(lignes(mode))
        sim('launch', U, APP); time.sleep(4)
        l = lignes(mode); retour = next((i for i in range(n, len(l)) if 'premier plan' in l[i]), k)
        r = heure(l[retour].split(' ')[0])
        proches = [x for x in l[retour:] if ' ' in x and x.split(' ')[0].count(':') == 2 and heure(x.split(' ')[0]) - r < 1.5]
        seuls = [x for x in proches if re.search(r'\be\d play @', x)]
        arretes = [x for x in proches if re.search(r'\be\d pause @', x)]
        apres = etats(l[retour:]); fin = apres[-1] if apres else None
        if pause:
            verdict = 'RESTE EN PAUSE' if fin and not any(p[0] for p in fin[2]) and fin[1] == 'pause' else 'REPART TOUT SEUL'
            dire(f'{mode} essai {essai + 1} (pause pendant l absence, tenue {avant and avant[1]}) : {verdict} ; lances par le telephone {len(seuls)}, arretes aussitot {len(arretes)} ; {fin and fin[1:]}')
            for x in (seuls + arretes)[:4]: dire('      ' + x[:80])
            if fin and fin[1] == 'pause': ordre('play')
            if not attendre(mode, lambda e: e[1] == 'lecture' and entendus(e), 12): dire(f'{mode} essai {essai + 1} : LA VOIX NE REPART PAS'); break
            avance(mode, 'apres une pause')
        else:
            attend = [i for i, p in enumerate(fin[2]) if p[1]] if fin else []
            ecoule = [fin[2][i][2] for i in attend]
            verdict = 'LE SUIVANT EST DEJA PARTI' if any(s > .5 for s in ecoule) else 'le suivant attend au debut'
            dire(f'{mode} essai {essai + 1} (simple retour) : {verdict} {ecoule} ; lances par le telephone {len(seuls)}, arretes aussitot {len(arretes)} ; {fin and fin[1:]}')
            for x in (seuls + arretes)[:4]: dire('      ' + x[:80])
            # Le passage suivant est-il entendu depuis son debut ?
            qui = entendus(fin) if fin else []
            m = len(lignes(mode))
            if attendre(mode, lambda e: entendus(e) and entendus(e) != qui, 20):
                time.sleep(.6); e = next(e for e in etats(lignes(mode)[m:]) if entendus(e) and entendus(e) != qui)
                s = e[2][entendus(e)[0]][2]
                dire(f"      le passage suivant commence a {s:.1f} s : " + ('DEBUT PERDU' if s > 1.2 else 'entendu depuis le debut'))
                avance(mode, 'au passage suivant')
            else: dire('      pas de passage suivant en 20 s')
        deux = [e for e in etats(lignes(mode)[n:]) if len(entendus(e)) > 1]
        if len(deux) > 1: dire(f'      DEUX VOIX a la fois pendant {len(deux) / 4:.1f} s')
    sim('terminate', U, APP); time.sleep(2)
