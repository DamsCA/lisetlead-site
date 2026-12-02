/**
 * A book's SVG or XML page is shown in the reader's frame like its HTML pages,
 * where a script would run as lisetlead.com and could read the reader's
 * session (audit of 2 Dec 2026: only XHTML/HTML pages went through the
 * sanitizer). Scripts, frames, event handlers, javascript: links and style
 * sheets that transform the page (XSLT) are taken out; the rest is left as is.
 */
const ACTIVE_TAGS = new Set([
  'script',
  'iframe',
  'frame',
  'frameset',
  'object',
  'embed',
  'applet',
  'handler',
  'listener',
  'set',
  'animate',
]);
const LINK_ATTRS = new Set([
  'href',
  'xlink:href',
  'src',
  'action',
  'formaction',
  'data',
  'to',
  'from',
  'values',
]);
const DANGEROUS_URL = /^\s*(javascript|vbscript|data\s*:\s*text\/html)/i;

export const isActivePageType = (type: string) =>
  /svg|(^|\/|\+)xml($|;)/i.test(type) && !/xhtml/i.test(type);

export const stripActiveContent = (data: string, type: string): string => {
  const parsedType = /svg/i.test(type) ? 'image/svg+xml' : 'application/xml';
  const doc = new DOMParser().parseFromString(data, parsedType);
  if (doc.getElementsByTagName('parsererror').length > 0) return '';
  const remove: Node[] = [];
  const walker = doc.createTreeWalker(doc, NodeFilter.SHOW_ALL);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.PROCESSING_INSTRUCTION_NODE) {
      remove.push(node);
      continue;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) continue;
    const el = node as Element;
    if (ACTIVE_TAGS.has(el.localName.toLowerCase())) {
      remove.push(el);
      continue;
    }
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      if (name.startsWith('on') || (LINK_ATTRS.has(name) && DANGEROUS_URL.test(attr.value))) {
        el.removeAttributeNode(attr);
      }
    }
  }
  for (const node of remove) node.parentNode?.removeChild(node);
  return new XMLSerializer().serializeToString(doc);
};
