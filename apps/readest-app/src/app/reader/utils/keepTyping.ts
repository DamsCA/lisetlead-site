/** One of our own fields, sheets or wheels has the keyboard. */
const OURS = 'input, textarea, select, [contenteditable="true"], [role="slider"], dialog, dialog *';

/**
 * Bringing words into view, foliate gives them the focus, for a screen reader.
 * The voice brings its sentence into view: a new speed restarts it, and the
 * speed's own wheel lost the keyboard after one key (28 Dec 2026). What has it,
 * among our fields, sheets and wheels, keeps it.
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
