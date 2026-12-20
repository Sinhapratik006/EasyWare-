// Small helpers for reading and changing the XML inside .pptx files.
export const NS = {
  a: 'http://schemas.openxmlformats.org/drawingml/2006/main',
  p: 'http://schemas.openxmlformats.org/presentationml/2006/main',
  r: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
};
export const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

export function parseXml(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('Part of this presentation is damaged.');
  return doc;
}

export const toXml = doc =>
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${new XMLSerializer().serializeToString(doc).replace(/^<\?xml[^>]*\?>\s*/, '')}`;

export const kids = (el, name) => [...(el?.children ?? [])].filter(child => !name || child.localName === name);
// child(shape, 'spPr', 'xfrm') follows a path of child names.
export const child = (el, ...names) => names.reduce((at, name) => (at ? kids(at, name)[0] : undefined), el);
export const all = (el, name) => [...(el?.getElementsByTagNameNS('*', name) ?? [])];
export const number = (el, name, fallback = 0) => (el?.hasAttribute(name) ? Number(el.getAttribute(name)) : fallback);

export const escapeXml = text => text.replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char]));

// Reads a piece of XML that uses the a:, p: and r: prefixes, ready to insert into doc.
export function fragment(doc, text) {
  const names = Object.entries(NS).map(([prefix, uri]) => `xmlns:${prefix}="${uri}"`).join(' ');
  return doc.importNode(parseXml(`<x ${names}>${text}</x>`).documentElement.firstElementChild, true);
}

// "ppt/slides/slide1.xml" and "../media/a.png" to "ppt/media/a.png".
export function joinPath(from, target) {
  if (target.startsWith('/')) return target.slice(1);
  const parts = from.split('/').slice(0, -1);
  for (const part of target.split('/')) {
    if (part === '..') parts.pop();
    else if (part !== '.') parts.push(part);
  }
  return parts.join('/');
}

export const relsPath = path => path.replace(/([^/]*)$/, '_rels/$1.rels');

// [{ id, type, target, external }]. "type" is the last word of the relationship type, such as "image".
export const readRels = (xml, path) => (xml ? kids(parseXml(xml).documentElement, 'Relationship') : []).map(el => {
  const external = el.getAttribute('TargetMode') === 'External';
  const target = el.getAttribute('Target');
  return { id: el.getAttribute('Id'), type: el.getAttribute('Type').split('/').pop(), fullType: el.getAttribute('Type'), external, target: external ? target : joinPath(path, target) };
});

export const writeRels = rels => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.map(rel =>
  `<Relationship Id="${escapeXml(rel.id)}" Type="${escapeXml(rel.fullType)}" Target="${escapeXml(rel.external ? rel.target : `/${rel.target}`)}"${rel.external ? ' TargetMode="External"' : ''}/>`).join('')}</Relationships>`;

export function freeId(used, prefix) {
  let n = 1;
  while (used.has(`${prefix}${n}`)) n++;
  return `${prefix}${n}`;
}
