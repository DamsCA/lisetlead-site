# Le recit de l'essai « telephone en poche » : les garanties donnees a l'appli par iOS,
# et l'instant ou elle est endormie.
import re, sys, time
D = sys.argv[1] if len(sys.argv) > 1 else '/tmp/poche'
def lignes(f):
    try: return open(f'{D}/{f}', encoding='utf-8', errors='replace').read().split('\n')
    except OSError: return []
L, recit, noms = lignes('garanties.txt'), [], {}
i = 0
while i < len(L):
    l = L[i]; j = i + 1
    while j < len(L) and not re.match(r'20\d\d-', L[j]): l += ' ' + L[j].strip(); j += 1
    i = j
    h = l[11:19]
    if 'Acquiring assertion targeting' in l:
        m = re.search(r'targeting (.*?) from originator (.*?) with description <RBSAssertionDescriptor\| "([^"]*)"? ?.*? ?ID:([0-9-]+)', l)
        if not m or not re.match(r'\[?app<com\.lisetlead\.app', m[1]) or 'UIScene' in m[1]: continue
        nom = re.sub(r'\d{4,}', 'N', m[3]); qui = re.sub(r'\(\(null\)\)|\{[^}]*\}', '', m[2])
        dom = ', '.join(f'{a}:{b}' for a, b in re.findall(r'domain:"([^"]+)" name:"([^"]+)"', l)) or ' '.join(re.findall(r'reason:(\w+)', l)[:1])
        if re.search(r'snapshot|measurement|KeyboardManagement|Relaying XPC|systemAnimationFence|Shared Background|FBApplicationProcess|after-life|Underlying', nom, re.I): continue
        noms[m[4]] = nom; recit.append((h, f'garantie « {nom} » ({dom}) par {qui[:44]}'))
    elif 'nvalidating assertion' in l:
        m = re.search(r'nvalidating assertion ([0-9-]+)', l)
        if m and m[1] in noms: recit.append((h, f'fin de « {noms.pop(m[1])} »'))
    elif 'running-suspended' in l and re.search(r'state for (\[?app<com\.lisetlead\.app[^:]*>)', l): recit.append((h, '*** APPLI ENDORMIE'))
for l in lignes('appli.txt'):
    if re.match(r'20\d\d-', l) and re.search(r'silent sound|Background task expired|WebProcess::prepareToSuspend: isSusp|did enter background|will enter foreground|screen was locked|resign active|DidBecomeActive', l):
        recit.append((l[11:19], 'appli : ' + re.sub(r'^.*?\] ', '', l)[:130]))
for l in lignes('notes.txt'):
    if l: t, n = l.split(' ', 1); recit.append((time.strftime('%H:%M:%S', time.localtime(int(t))), '=== ' + n))
avant = None
for h, t in sorted(recit, key=lambda x: x[0]):
    if (h, t) != avant: print(h, t)
    avant = (h, t)
