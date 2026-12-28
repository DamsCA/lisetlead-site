/** The player at the bottom of the page: its height, and the air around it, in px. */
export const BAR_HEIGHT = 60;
export const BAR_AIR = 8;

/** The reader's dock on a phone, above the screen's safe area: its own height
 * (NavigationBar: 6 + 30 + 2 + 16 + 10, and its edge) and the 8 px under it. */
const DOCK = 74;

/** From the safe area to what stands over the dock, with the same air again. */
const OVER_DOCK = DOCK + BAR_AIR;

/** What the phone keeps at the bottom of the screen, as the dock counts it. */
export const bottomInset = (inset: number, isAndroid?: boolean) =>
  isAndroid ? inset : inset * 0.33;

/** From the bottom of the screen to the player: over the dock when it is shown. */
export const barBottom = (inset: number, isAndroid?: boolean, overDock = false) =>
  bottomInset(inset, isAndroid) + BAR_AIR + (overDock ? DOCK : 0);

/** The same for the dock's panels, which are placed like the dock itself. */
export const panelBottom = (inset: number, isAndroid?: boolean) =>
  isAndroid
    ? `calc(env(safe-area-inset-bottom) + ${OVER_DOCK}px)`
    : `${bottomInset(inset) + OVER_DOCK}px`;

/** The place the page leaves to the player, so that it hides no line. */
export const barSpace = (inset: number, isAndroid?: boolean) =>
  barBottom(inset, isAndroid) + BAR_HEIGHT + BAR_AIR;
