# saut.py <telephone> <mode...> : passe derriere une autre appli juste avant la fin d'un
# enregistrement, plusieurs fois, et regarde si le suivant va jusqu'au bout.
import re, subprocess, sys, time, os
U, modes = sys.argv[1], sys.argv[2:]
S = '/tmp/saut'
D = [12.0, 9.0, 15.0]
APP = 'com.lisetlead.temoin'
def sim(*a, **k): return subprocess.run(['xcrun', 'simctl', *a], capture_output=True, text=True, **k)
def heure(t): h, m, s = t.split(':'); return int(h) * 3600 + int(m) * 60 + float(s)
def lignes(mode):
    try: return open(f'{S}/page-{mode}.txt', encoding='utf-8').read().split('\n')[:-1]
    except FileNotFoundError: return []
def place(mode):
    """(heure, numero, seconde dans l'enregistrement) de la derniere ligne de lecture."""
    for l in reversed(lignes(mode)[-12:]):
        m = re.match(r'(\S+) lecture ([\d.]+) \|', l)
        if m:
            e = float(m[2]); t = e % 36; n = int(e // 36) * 3
            for d in D:
                if t < d: return heure(m[1]), n, t, d
                t -= d; n += 1
    return None
bilan = open(f'{S}/bilan.txt', 'a')
def dire(t): print(t, flush=True); bilan.write(t + '\n'); bilan.flush()
for mode in modes:
    os.environ['SIMCTL_CHILD_MODE'] = mode
    sim('launch', '--terminate-running-process', U, APP)
    t = time.time()
    while not place(mode) and time.time() - t < 60: time.sleep(.3)
    if not place(mode): dire(f'{mode} : la voix ne part pas'); continue
    debut = time.strftime('%Y-%m-%d %H:%M:%S')
    time.sleep(4); avance = 2.0
    for essai in range(6):
        # Attendre le bon moment : il reste « avance » secondes a l'enregistrement en cours.
        t = time.time()
        while time.time() - t < 60:
            p = place(mode)
            if p and p[3] - p[2] <= avance and p[3] - p[2] > avance - .8: break
            time.sleep(.05)
        n = p[1]; k = len(lignes(mode))
        sim('launch', U, 'com.apple.Preferences')
        time.sleep(22)
        l = lignes(mode)[k - 2:]
        fond = next((heure(x.split(' ')[0]) for x in l if 'arriere-plan' in x), None)
        # Le trajet de l'enregistrement suivant, seconde par seconde.
        dep = fin = None; av = None; sauts = []
        for x in l:
            m = re.match(r'(\S+) lecture ([\d.]+) \|', x)
            if not m: continue
            h, e = heure(m[1]), float(m[2])
            if av and e - av[1] > h - av[0] + 1.5: sauts.append(f'{m[1]} : {av[1]:.1f} -> {e:.1f} en {h - av[0]:.2f} s')
            av = (h, e)
        fins = [x for x in l if re.search(r'\be[01] ended', x)]
        joue = [x for x in l if re.search(r'\be[01] playing', x)]
        d1 = heure(joue[0].split(' ')[0]) if joue else None
        ecart = d1 - fond if d1 and fond else None
        # Apres une fausse fin : la voix revient-elle, et va-t-elle au bout ?
        for x in l:
            if re.search(r'\be[01] (ended|seeking|play|playing)\b', x): dire('      ' + x[:90])
        dire(f"{mode} essai {essai + 1} : le suivant part {ecart if ecart is None else round(ecart, 2)} s apres le fond | "
             + ' ; '.join(f.split(' pret')[0] for f in fins) + ' | ' + ('SAUT ' + ' / '.join(sauts) if sauts else 'pas de saut'))
        if ecart is not None: avance = max(.4, min(6, avance - (ecart - .5) * .8))
        sim('launch', U, APP); time.sleep(3)
    f = open(f'{S}/systeme-{mode}.txt', 'w')
    subprocess.run(['xcrun', 'simctl', 'spawn', U, 'log', 'show', '--style', 'compact', '--info', '--start', debut, '--predicate',
        '(process CONTAINS "WebKit" AND (category == "Media" OR category == "MediaPerformance" OR category == "ProcessSuspension" OR category == "Process" OR subsystem == "com.apple.coremedia")) OR (process == "Temoin" AND category == "SoundKeeper")'],
        stdout=f, stderr=subprocess.STDOUT, timeout=240)
    f.close(); subprocess.run(['gzip', '-f', f'{S}/systeme-{mode}.txt'])
    sim('terminate', U, APP); time.sleep(2)
