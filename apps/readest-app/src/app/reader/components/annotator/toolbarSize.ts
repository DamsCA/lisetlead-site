/** The card over a chosen word: its cells and rows, in px. */
export const TOOL_WIDTH = 84;
export const TOOL_HEIGHT = 54;
export const STYLES_HEIGHT = 52;
export const CARD_AIR = 6;

/** One row up to five tools, then two rows of the same length. */
export const toolColumns = (count: number) =>
  count <= 5 ? Math.max(count, 1) : Math.ceil(count / 2);

/** How wide and high the card is: its tools, and the highlight's styles above them. */
export const toolbarSize = (count: number, withStyles: boolean, maxWidth: number) => {
  const columns = toolColumns(count);
  const rows = Math.ceil(count / columns);
  // The styles and the colours need the room of four tools.
  const wide = withStyles ? Math.max(columns, 4) : columns;
  return {
    width: Math.min(wide * TOOL_WIDTH + 2 * CARD_AIR, maxWidth),
    height: rows * TOOL_HEIGHT + 2 * CARD_AIR + (withStyles ? STYLES_HEIGHT : 0),
  };
};
