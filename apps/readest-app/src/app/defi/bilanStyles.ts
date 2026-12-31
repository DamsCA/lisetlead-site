// The look of the story of the results (BilanStory.tsx): midnight blue, gold, silver,
// bronze. Written here in plain CSS, like the welcome tour (library/components/Tutoriel.tsx):
// the story covers the page, whatever the reader's theme.

export const STYLES = `
.lb {
  --ton: #e8c06a;
  --grossi: 1;
  position: fixed; inset: 0; z-index: 900;
  display: flex; align-items: center; justify-content: center; gap: 18px;
  background: #070a12; color: #f3ecdd;
  font-family: 'DM Sans Variable', ui-sans-serif, system-ui, sans-serif;
  -webkit-tap-highlight-color: transparent;
  user-select: none; -webkit-user-select: none; -webkit-touch-callout: none;
  touch-action: none; outline: none;
  animation: lb-fondu .3s ease both;
}
:where(.lb) :is(h2, p, ul, ol) { margin: 0; padding: 0; }
:where(.lb) :is(ul, ol) { list-style: none; }
:where(.lb) button { font: inherit; color: inherit; cursor: pointer; border: 0; background: none; padding: 0; }
.lb button:focus-visible { outline: 3px solid #e8c06a; outline-offset: 3px; }
.lb__scene {
  position: relative; isolation: isolate; overflow: hidden;
  width: 100%; height: 100%;
  display: flex; flex-direction: column;
  background: linear-gradient(180deg, #17244c 0%, #101728 46%, #0a0f1c 100%);
}
.lb__lueur {
  position: absolute; inset: 0; z-index: -1; pointer-events: none;
  background:
    radial-gradient(ellipse 95% 46% at 50% 22%, color-mix(in srgb, var(--ton) 30%, transparent), transparent 72%),
    radial-gradient(ellipse 90% 40% at 50% 104%, rgba(71,103,179,.38), transparent 72%);
  transition: opacity .4s ease;
}
@supports not (background: color-mix(in srgb, red 30%, transparent)) {
  .lb__lueur { background: radial-gradient(ellipse 95% 46% at 50% 22%, rgba(120,140,200,.28), transparent 72%); }
}
.lb__fleche {
  display: none; flex: none; width: 48px; height: 48px; border-radius: 999px;
  align-items: center; justify-content: center;
}
.lb .lb__fleche { background: rgba(243,236,221,.1); }
.lb .lb__fleche:hover { background: rgba(243,236,221,.18); }
.lb__fleche[disabled] { opacity: .25; cursor: default; }
@media (min-width: 700px) and (min-height: 560px) {
  .lb { background: rgba(7,10,18,.9); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); }
  .lb__scene {
    width: min(27rem, 60vw); height: min(94vh, 54rem);
    border-radius: 30px; box-shadow: 0 40px 120px rgba(0,0,0,.6), 0 0 0 1px rgba(243,236,221,.08);
  }
  .lb__fleche { display: flex; }
}

/* The bars, the round, and the way out */
.lb__haut { position: relative; z-index: 3; padding: calc(var(--haut) + 10px) 14px 0; }
.lb__barres { display: flex; gap: 4px; }
.lb__barre { flex: 1; height: 3px; border-radius: 3px; overflow: hidden; background: rgba(243,236,221,.24); }
.lb__barre i { display: block; height: 100%; border-radius: 3px; background: #f3ecdd; transform: scaleX(0); transform-origin: left; }
.lb__barre--faite i { transform: none; }
.lb__barre--active i { animation: lb-avance var(--duree) linear both; }
.lb--pause .lb__barre--active i { animation-play-state: paused; }
.lb__entete { display: flex; align-items: center; gap: 8px; margin-top: 6px; min-height: 44px; font-size: 14px; font-weight: 600; }
.lb__entete img { width: 24px; height: 24px; border-radius: 7px; }
.lb__entete span { flex: 1; min-width: 0; color: rgba(243,236,221,.86); }
.lb .lb__croix { width: 44px; height: 44px; margin-right: -8px; display: flex; align-items: center; justify-content: center; border-radius: 999px; }

/* One idea per screen */
.lb__corps {
  position: relative; z-index: 1; flex: 1; min-height: 0;
  display: flex; flex-direction: column; justify-content: center; justify-content: safe center;
  padding: 6px 24px 12px;
}
/* Too tall even drawn smaller (BilanStory.tsx, faireTenir): it slides under the finger. */
.lb__corps.lb__corps--long { overflow-y: auto; justify-content: flex-start; touch-action: pan-y; }
.lb__corps > * { animation: lb-monte .55s cubic-bezier(.2,.85,.3,1) both; animation-delay: calc(var(--i, 0) * 95ms + 60ms); }
.lb__bas { position: relative; z-index: 3; padding: 4px 20px calc(var(--bas) + 20px); }
.lb__bas:empty { padding-top: 0; }
.lb .lb-bouton {
  display: flex; width: 100%; min-height: 54px; align-items: center; justify-content: center; gap: 10px;
  border-radius: 999px; padding: 14px 22px; background: #e8c06a; color: #101728;
  font-size: 17px; font-weight: 700; line-height: 1.2;
  animation: lb-monte .55s cubic-bezier(.2,.85,.3,1) .5s both;
}
.lb .lb-bouton:active { transform: scale(.98); }
.lb-titre {
  font-family: 'Bricolage Grotesque Variable', 'DM Sans Variable', ui-sans-serif, sans-serif;
  font-weight: 700; font-size: clamp(1.7rem, 4.6vh, 2.35rem); line-height: 1.08; letter-spacing: -.01em;
  text-wrap: balance;
}
.lb-sur { font-size: 15px; font-weight: 700; color: var(--ton); }
.lb-texte { font-size: clamp(1rem, 2.25vh, 1.13rem); line-height: 1.5; color: rgba(243,236,221,.92); text-wrap: pretty; }
.lb-chiffre { font-family: 'Bricolage Grotesque Variable', 'DM Sans Variable', ui-sans-serif, sans-serif; font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap; }

/* 1. The month is over */
.lb-ouverture { text-align: center; align-items: center; gap: clamp(10px, 2.2vh, 20px); }
.lb-mascotte { width: min(86%, 40vh); aspect-ratio: 1; object-fit: contain; margin: -3vh 0 -2.4vh; filter: drop-shadow(0 18px 30px rgba(0,0,0,.35)); }
.lb-totaux { display: grid; grid-template-columns: repeat(3, 1fr); width: 100%; margin-top: clamp(4px, 1.4vh, 14px); }
.lb-totaux li + li { border-left: 1px solid rgba(243,236,221,.16); }
.lb-totaux .lb-chiffre { display: block; font-size: clamp(1.35rem, 3.7vh, 1.85rem); line-height: 1.1; color: #f3ecdd; }
.lb-totaux span:last-child { display: block; margin-top: 3px; font-size: 13px; line-height: 1.25; color: rgba(243,236,221,.74); }

/* 2, 3, 4. Third, second, first */
.lb-place { align-items: center; text-align: center; }
.lb-portrait { position: relative; display: block; flex: none; width: var(--cote); }
.lb-portrait__rond {
  display: flex; align-items: center; justify-content: center; overflow: hidden;
  width: var(--cote); height: var(--cote); border-radius: 999px; object-fit: cover;
  box-shadow: 0 0 0 4px var(--anneau, var(--ton)), 0 22px 44px rgba(0,0,0,.4);
  font-family: 'Bricolage Grotesque Variable', sans-serif; font-weight: 700; color: #fff;
  font-size: calc(var(--cote) * .46 / var(--grossi)); line-height: 1;
}
.lb-portrait__couronne { position: absolute; left: 50%; bottom: calc(100% - 4px); translate: -50% 0; color: #e8c06a; filter: drop-shadow(0 4px 8px rgba(0,0,0,.35)); }
.lb-portrait__medaille {
  --m: clamp(27px, calc(var(--cote) * .27), 42px);
  position: absolute; left: 50%; bottom: calc(var(--m) * -.36); translate: -50% 0;
  display: flex; align-items: center; justify-content: center; width: var(--m); height: var(--m); border-radius: 999px;
  background: linear-gradient(160deg, color-mix(in srgb, var(--ton) 70%, #fff), var(--ton)); background-color: var(--ton);
  box-shadow: 0 0 0 4px #131c36, 0 8px 18px rgba(0,0,0,.4); color: #101728;
  font-family: 'Bricolage Grotesque Variable', sans-serif; font-weight: 800; font-size: calc(var(--m) * .53 / var(--grossi)); line-height: 1;
}
.lb-place .lb-portrait { margin-top: clamp(14px, 3vh, 28px); }
.lb-place--une .lb-portrait { margin-top: clamp(44px, 7.4vh, 64px); }
.lb-place .lb-titre { margin-top: clamp(26px, 4vh, 34px); max-width: 100%; overflow-wrap: anywhere; }
.lb-place__points { margin-top: 4px; font-size: clamp(1.25rem, 3.2vh, 1.6rem); color: var(--ton); }
.lb-pastille {
  display: inline-flex; align-items: center; height: 26px; padding: 0 12px; margin-top: 10px; border-radius: 999px;
  font-size: 13px; font-weight: 600; background: rgba(243,236,221,.12); box-shadow: inset 0 0 0 1px rgba(243,236,221,.2);
}
.lb-faits { width: 100%; margin-top: clamp(14px, 3vh, 28px); border-radius: 22px; background: rgba(11,17,32,.5); box-shadow: inset 0 0 0 1px rgba(243,236,221,.08); }
.lb-faits li { display: grid; grid-template-columns: 26px auto 1fr; align-items: center; column-gap: 12px; padding: clamp(10px, 1.8vh, 15px) 18px; text-align: left; }
.lb-faits li + li { border-top: 1px solid rgba(243,236,221,.1); }
.lb-faits svg { color: var(--ton); }
.lb-faits .lb-chiffre { font-size: clamp(1.15rem, 2.8vh, 1.4rem); line-height: 1.1; }
.lb-faits span:last-child { font-size: 14px; line-height: 1.25; color: rgba(243,236,221,.78); }

/* 5. The podium, and the books */
.lb-podium { justify-content: flex-start; text-align: center; }
/* The padding is the place of the crown. */
.lb-marches { display: grid; grid-template-columns: 1fr 1.12fr 1fr; align-items: end; gap: 8px; width: 100%; margin-top: auto; padding-top: 40px; }
.lb-marche { display: flex; min-width: 0; flex-direction: column; align-items: center; }
.lb-marche__nom { margin-top: 10px; width: 100%; font-weight: 700; font-size: clamp(calc(11px / var(--grossi)), calc((100vw - 64px) / (1.81 * var(--lettres, 8) * var(--grossi))), 15px); line-height: 1.15; overflow-wrap: anywhere; }
.lb-marche__points { margin-top: 2px; font-size: 13px; color: rgba(243,236,221,.74); font-variant-numeric: tabular-nums; }
.lb-marche__bloc {
  width: 100%; margin-top: 10px; border-radius: 16px 16px 0 0; display: flex; justify-content: center; padding-top: 10px;
  background: linear-gradient(180deg, color-mix(in srgb, var(--ton) 92%, #fff), color-mix(in srgb, var(--ton) 60%, #101728));
  background-color: var(--ton);
  font-family: 'Bricolage Grotesque Variable', sans-serif; font-weight: 800; line-height: 1; color: rgba(16,23,40,.78);
  transform-origin: bottom; animation: lb-pousse .7s cubic-bezier(.2,.9,.25,1) both; animation-delay: calc(var(--i, 0) * 95ms);
}
.lb-remise { width: 100%; margin-bottom: auto; border-radius: 0 0 22px 22px; background: #f3ecdd; color: #101728; padding: clamp(14px, 2.4vh, 20px) 18px; text-align: left; }
/* How high each one stands. */
.lb-marche--1 { --h: min(24vh, 210px); }
.lb-marche--2 { --h: min(16.5vh, 146px); }
.lb-marche--3 { --h: min(11.5vh, 100px); }
.lb-marche__bloc { height: var(--h); font-size: calc(34px / var(--grossi)); }
.lb-marche--1 .lb-marche__bloc { font-size: calc(46px / var(--grossi)); }
.lb-remise__titre { text-wrap: balance; font-family: 'Bricolage Grotesque Variable', sans-serif; font-weight: 700; font-size: clamp(1.15rem, 2.7vh, 1.35rem); line-height: 1.15; }
.lb-remise__texte { margin-top: 6px; font-size: 15px; line-height: 1.45; }

/* 6. The reader's own month */
.lb-vous { gap: clamp(12px, 2.3vh, 22px); }
.lb-vous__qui { display: flex; align-items: center; gap: 12px; }
.lb-vous__qui p { line-height: 1.25; }
.lb-vous__qui b { display: block; font-size: 17px; line-height: 1.2; overflow-wrap: anywhere; }
.lb-vous__qui p span { font-size: 14px; color: rgba(243,236,221,.76); font-variant-numeric: tabular-nums; }
.lb-vous__mois { position: relative; }
/* The picture has wide clear margins: she stands beside the calendar, never on it. */
.lb-vous__mois img { position: absolute; right: min(-2.6vh, -18px); bottom: -.6vh; width: min(20.5vh, 41vw, 172px); aspect-ratio: 1; object-fit: contain; pointer-events: none; }
.lb-calendrier { display: grid; grid-template-columns: repeat(7, clamp(22px, 3.5vh, 30px)); gap: clamp(4px, .7vh, 6px); }
.lb-calendrier li {
  display: flex; align-items: center; justify-content: center; aspect-ratio: 1; border-radius: 8px;
  font-size: calc(11px / var(--grossi)); font-weight: 600; line-height: 1; font-variant-numeric: tabular-nums;
  background: rgba(243,236,221,.07); color: rgba(243,236,221,.42);
}
.lb-calendrier .lb-j { background: none; aspect-ratio: auto; height: 14px; color: rgba(243,236,221,.55); }
.lb-calendrier .lb-j--peu { background: rgba(232,192,106,.2); color: #f0d698; box-shadow: inset 0 0 0 1px rgba(232,192,106,.45); }
.lb-calendrier .lb-j--lu { background: #e8c06a; color: #101728; font-weight: 800; }
.lb-legende { display: flex; flex-wrap: wrap; gap: 4px 14px; margin-top: 9px; font-size: 12px; color: rgba(243,236,221,.7); }
.lb-legende i { display: inline-block; width: 10px; height: 10px; margin-right: 6px; border-radius: 3px; background: #e8c06a; }
.lb-legende .lb-peu i { background: rgba(232,192,106,.2); box-shadow: inset 0 0 0 1px rgba(232,192,106,.55); }

/* 7. The winner's book */
.lb-livre { align-items: center; text-align: center; gap: clamp(12px, 2.4vh, 22px); }
.lb-couverture {
  --l: min(212px, 25vh);
  position: relative; width: var(--l); aspect-ratio: 5 / 7.4; border-radius: 6px 14px 14px 6px;
  padding: calc(var(--l) * .11) calc(var(--l) * .07) calc(var(--l) * .1) calc(var(--l) * .15);
  display: flex; flex-direction: column; justify-content: space-between; text-align: left;
  background: linear-gradient(140deg, #f2cf80 0%, #dfae4c 58%, #c08f31 100%); color: #101728;
  box-shadow: 0 34px 60px rgba(0,0,0,.5), inset 10px 0 14px -10px rgba(0,0,0,.42), inset -1px 0 0 rgba(255,255,255,.3);
}
.lb-couverture::after { content: ''; position: absolute; inset: 0 auto 0 7%; width: 1px; background: rgba(16,23,40,.22); }
.lb-couverture b { font-family: 'Bricolage Grotesque Variable', sans-serif; font-weight: 800; font-size: calc(var(--l) * .122 / var(--grossi)); line-height: 1.06; letter-spacing: -.015em; }
.lb-couverture span { font-size: calc(var(--l) * .07 / var(--grossi)); font-weight: 600; }
.lb-livre .lb-texte, .lb-livre .lb-note { text-wrap: balance; }
.lb-note { font-size: 14px; line-height: 1.45; color: rgba(243,236,221,.74); }

/* 8. The next month */
.lb-lecon { gap: clamp(14px, 2.6vh, 24px); }
.lb-duel { display: grid; gap: 14px; width: 100%; }
.lb-duel li { display: grid; gap: 7px; }
.lb-duel p { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; font-size: 15px; font-weight: 600; }
.lb-duel .lb-chiffre { font-size: 1.35rem; }
.lb-duel__barre { display: block; height: clamp(20px, 3.4vh, 30px); border-radius: 10px; transform-origin: left; animation: lb-avance 1s cubic-bezier(.2,.85,.3,1) .35s both; }

@keyframes lb-fondu { from { opacity: 0 } }
@keyframes lb-monte { from { opacity: 0; transform: translateY(16px) } }
@keyframes lb-pousse { from { transform: scaleY(0) } }
@keyframes lb-avance { from { transform: scaleX(0) } to { transform: scaleX(1) } }

/* A short screen: iPhone SE, a phone lying down. */
@media (max-height: 600px) {
  .lb-place .lb-portrait { --cote: 74px !important; }
  .lb-vous__qui { display: none; }
  .lb-marche--1 { --h: 18vh; }
  .lb-marche--2 { --h: 12.5vh; }
  .lb-marche--3 { --h: 9vh; }
  .lb-couverture { --l: 21vh; }
  .lb__corps { padding-top: 0; }
}
@media (max-height: 520px) {
  .lb-texte { font-size: .94rem; line-height: 1.42; }
  .lb-place .lb-titre { margin-top: 20px; }
  .lb-place--une .lb-portrait { margin-top: 36px; }
  .lb-pastille { margin-top: 6px; }
  .lb-faits { margin-top: 12px; }
  .lb-faits li { padding-block: 7px; }
  .lb-portrait__couronne svg { width: 32px; height: 32px; }
  .lb-marche--1 { --h: 13vh; }
  .lb-marche--2 { --h: 9vh; }
  .lb-marche--3 { --h: 6.5vh; }
  .lb-marche__nom, .lb-marche__bloc { margin-top: 6px; }
  .lb-podium .lb-portrait__couronne svg { width: 26px; height: 26px; }
  .lb-marches { padding-top: 22px; }
  .lb-remise { padding-block: 12px; }
  .lb-remise__texte { margin-top: 4px; font-size: 14px; line-height: 1.38; }
  .lb-calendrier { gap: 3px; }
  .lb-livre { gap: 9px; }
  .lb-couverture { --l: 17vh; }
  .lb-lecon { gap: 12px; }
  .lb-duel { gap: 8px; }
  .lb__bas { padding-bottom: calc(var(--bas) + 12px); }
}
@media (prefers-reduced-motion: reduce) {
  .lb, .lb * { animation-duration: .01ms !important; animation-delay: 0s !important; }
}
`;
