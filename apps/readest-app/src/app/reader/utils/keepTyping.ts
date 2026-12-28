/** One of our own fields, sheets or wheels has the keyboard. */
const OURS = 'input, textarea, select, [contenteditable="true"], [role="slider"], dialog, dialog *';

/**
 * Bringing words into view, foliate gives them the focus, for a screen reader.
 * The voice does it at every sentence: a note or a search being typed lost its
 * keyboard each time (28 Dec 2026). While a field of ours has it, it keeps it.
 */
export const keepTyping = (page: Document) => {
  const proto = page.defaultView?.HTMLElement?.prototype;
  if (!proto) return;
  const focus = proto.focus;
  proto.focus = function (this: HTMLElement, options?: FocusOptions) {
    if (document.activeElement?.matches(OURS)) return;
    focus.call(this, options);
  };
};
