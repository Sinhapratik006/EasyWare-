// Opens and saves .pptx files in the browser. A .pptx is a zip of XML parts that point to each other.
//
// Only slides are edited. A slide is { id, path, xml, rels }, where xml is text, so old versions can be kept for undo.
// Every other part is written back as it was.
import { dataUrlBytes } from './picture.js';
import { REL, all, child, escapeXml, fragment, freeId, kids, number, parseXml, readRels, relsPath, toXml, writeRels } from './xml.js';

const CONTENT_TYPES = '[Content_Types].xml';
const SLIDE_TYPE = 'application/vnd.openxmlformats-officedocument.presentationml.slide+xml';
const PICTURES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', svg: 'image/svg+xml', webp: 'image/webp' };
const EMU = 12700; // per point

const decode = bytes => new TextDecoder().decode(bytes);
const encode = text => new TextEncoder().encode(text);
const extension = path => path.split('.').pop().toLowerCase();

const partText = (deck, path) => (deck.parts.has(path) ? decode(deck.parts.get(path)) : '');

// Parsed XML of the parts that never change: layouts, masters and themes.
export function partXml(deck, path) {
  if (!deck.xml.has(path)) deck.xml.set(path, deck.parts.has(path) ? parseXml(partText(deck, path)) : null);
  return deck.xml.get(path);
}

export function partRels(deck, path) {
  if (!deck.rels.has(path)) deck.rels.set(path, readRels(partText(deck, relsPath(path)), path));
  return deck.rels.get(path);
}

// An address the browser can show, or null for formats it does not know, such as EMF.
export function pictureUrl(deck, path) {
  const type = PICTURES[extension(path ?? '')];
  if (!type || !deck.parts.has(path)) return null;
  if (!deck.urls.has(path)) deck.urls.set(path, URL.createObjectURL(new Blob([deck.parts.get(path)], { type })));
  return deck.urls.get(path);
}

export const closeDeck = deck => deck.urls.forEach(url => URL.revokeObjectURL(url));

export async function openPptx(file) {
  const { default: JSZip } = await import('jszip');
  let parts;
  try {
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const files = Object.values(zip.files).filter(entry => !entry.dir);
    parts = new Map(await Promise.all(files.map(async entry => [entry.name.replace(/^\//, ''), await entry.async('uint8array')])));
  } catch (cause) {
    throw new Error('This file could not be opened. It must be a .pptx without a password. Save older .ppt files as .pptx first.', { cause });
  }
  return readDeck(parts, file.name);
}

// Returns { deck, slides }. Sizes are in points.
export function readDeck(parts, name) {
  const deck = { name, parts, xml: new Map(), rels: new Map(), urls: new Map() };
  deck.main = readRels(partText(deck, '_rels/.rels'), '').find(rel => rel.type === 'officeDocument')?.target;
  const main = deck.main && partXml(deck, deck.main);
  if (main?.documentElement.localName !== 'presentation') throw new Error('This file is not a PowerPoint presentation.');
  const size = child(main.documentElement, 'sldSz');
  deck.w = number(size, 'cx', 12192000) / EMU;
  deck.h = number(size, 'cy', 6858000) / EMU;
  const rels = partRels(deck, deck.main);
  const slides = kids(child(main.documentElement, 'sldIdLst'), 'sldId').map(el => {
    const path = rels.find(rel => rel.id === el.getAttributeNS(REL, 'id'))?.target;
    return { id: crypto.randomUUID(), path, xml: partText(deck, path), rels: readRels(partText(deck, relsPath(path ?? '')), path) };
  }).filter(slide => slide.xml);
  deck.layouts = rels.filter(rel => rel.type === 'slideMaster').flatMap(master => {
    const own = partRels(deck, master.target);
    return all(partXml(deck, master.target), 'sldLayoutId')
      .map(el => own.find(rel => rel.id === el.getAttributeNS(REL, 'id'))?.target)
      .filter(path => path && partXml(deck, path))
      .map(path => ({ path, name: child(partXml(deck, path).documentElement, 'cSld').getAttribute('name') || 'Layout' }));
  });
  return { deck, slides };
}

export const layoutOf = slide => slide.rels.find(rel => rel.type === 'slideLayout')?.target;

const NOT_COPIED = ['dt', 'ftr', 'sldNum', 'hdr', 'pic', 'chart', 'tbl', 'dgm', 'media', 'clipArt'];

// An empty slide with the text boxes of a layout. New slides get a path when the file is saved.
export function newSlide(deck, layout) {
  const shapes = all(partXml(deck, layout), 'ph').filter(ph => !NOT_COPIED.includes(ph.getAttribute('type'))).map((ph, i) => {
    const attributes = ['type', 'orient', 'sz', 'idx'].filter(key => ph.hasAttribute(key)).map(key => ` ${key}="${escapeXml(ph.getAttribute(key))}"`).join('');
    const name = /^(ctrT|t)itle$/.test(ph.getAttribute('type') ?? '') ? 'Title' : 'Text';
    return `<p:sp><p:nvSpPr><p:cNvPr id="${i + 2}" name="${name} ${i + 1}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph${attributes}/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/><a:p/></p:txBody></p:sp>`;
  });
  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${REL}" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${shapes.join('')}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
  return { id: crypto.randomUUID(), path: null, xml, rels: [{ id: 'rId1', type: 'slideLayout', fullType: `${REL}/slideLayout`, target: layout }] };
}

// Notes and comments belong to one slide, so a copy starts without them.
export const copySlide = slide => ({ ...slide, id: crypto.randomUUID(), path: null, rels: slide.rels.filter(rel => !/^(notesSlide|comments?)$/i.test(rel.type)) });

// Stores a picture in the file. Returns the slide's new relationships and the picture's id in them.
export function addPicture(deck, slide, picture) {
  const names = new Set([...deck.parts.keys()].map(path => path.replace(/\.\w+$/, '')));
  const path = `${freeId(names, 'ppt/media/picture')}.${picture.ext}`;
  deck.parts.set(path, dataUrlBytes(picture.src));
  const id = freeId(new Set(slide.rels.map(rel => rel.id)), 'rId');
  return { rels: [...slide.rels, { id, type: 'image', fullType: `${REL}/image`, target: path }], id };
}

// Copies a chart or diagram with the parts it uses, so that two slides never share one.
function ownPart(parts, types, rel) {
  if (rel.external || !parts.has(rel.target) || !/^ppt\/(charts|diagrams|embeddings|drawings|ink|tags)\//.test(rel.target)) return rel;
  const [, start, end] = rel.target.match(/^(.*?)\d*(\.\w+)$/);
  let n = 1;
  while (parts.has(`${start}${n}${end}`)) n++;
  const target = `${start}${n}${end}`;
  parts.set(target, parts.get(rel.target));
  if (types.has(`/${rel.target}`)) types.set(`/${target}`, types.get(`/${rel.target}`));
  const inner = parts.get(relsPath(rel.target));
  if (inner) parts.set(relsPath(target), encode(writeRels(readRels(decode(inner), rel.target).map(r => ownPart(parts, types, r)))));
  return { ...rel, target };
}

// Links to deleted slides would make PowerPoint report a damaged file.
function dropDeadLinks(slide, parts) {
  const dead = new Set(slide.rels.filter(rel => !rel.external && !parts.has(rel.target)).map(rel => rel.id));
  if (!dead.size) return slide;
  const doc = parseXml(slide.xml);
  for (const name of ['hlinkClick', 'hlinkHover', 'hlinkMouseOver']) {
    all(doc, name).filter(el => dead.has(el.getAttributeNS(REL, 'id'))).forEach(el => el.remove());
  }
  return { ...slide, xml: toXml(doc), rels: slide.rels.filter(rel => !dead.has(rel.id)) };
}

// Removes parts that nothing points to any more, so deleted slides and pictures are really gone.
function dropUnused(parts) {
  const used = new Set([CONTENT_TYPES, '_rels/.rels']);
  const queue = readRels(decode(parts.get('_rels/.rels')), '');
  while (queue.length) {
    const { target, external } = queue.pop();
    if (external || used.has(target) || !parts.has(target)) continue;
    used.add(target);
    const rels = relsPath(target);
    if (!parts.has(rels)) continue;
    used.add(rels);
    queue.push(...readRels(decode(parts.get(rels)), target));
  }
  for (const path of [...parts.keys()]) if (!used.has(path)) parts.delete(path);
}

function writeSlideList(deck, parts, slides) {
  const doc = parseXml(decode(parts.get(deck.main)));
  const root = doc.documentElement;
  const oldRels = readRels(decode(parts.get(relsPath(deck.main))), deck.main);
  const rels = oldRels.filter(rel => rel.type !== 'slide' || slides.some(slide => slide.path === rel.target));
  let list = child(root, 'sldIdLst');
  const old = new Map(kids(list, 'sldId').map(el => [oldRels.find(rel => rel.id === el.getAttributeNS(REL, 'id'))?.target, el]));
  if (!list) {
    list = fragment(doc, '<p:sldIdLst/>');
    (child(root, 'handoutMasterIdLst') ?? child(root, 'notesMasterIdLst') ?? child(root, 'sldMasterIdLst')).after(list);
  }
  let nextId = Math.max(255, ...[...old.values()].map(el => number(el, 'id')));
  list.replaceChildren(...slides.map(({ path }) => {
    if (old.has(path)) return old.get(path);
    const id = freeId(new Set([...oldRels, ...rels].map(rel => rel.id)), 'rId');
    rels.push({ id, type: 'slide', fullType: `${REL}/slide`, target: path });
    return fragment(doc, `<p:sldId id="${++nextId}" r:id="${id}"/>`);
  }));
  if (slides.map(slide => slide.path).join() !== [...old.keys()].join()) {
    // Sections and custom shows list the slides too, and would no longer match.
    all(doc, 'sectionLst').forEach(el => el.parentNode.remove());
    child(root, 'custShowLst')?.remove();
    const extensions = child(root, 'extLst');
    if (extensions && !extensions.children.length) extensions.remove();
  }
  parts.set(deck.main, encode(toXml(doc)));
  parts.set(relsPath(deck.main), encode(writeRels(rels)));
}

function writeTypes(parts, doc, types) {
  const root = doc.documentElement;
  const known = new Set(all(doc, 'Default').map(el => el.getAttribute('Extension').toLowerCase()));
  all(doc, 'Override').forEach(el => el.remove());
  const add = (name, key, keyValue, type) => {
    const el = doc.createElementNS(root.namespaceURI, name);
    el.setAttribute(key, keyValue);
    el.setAttribute('ContentType', type);
    return el;
  };
  for (const ext of new Set([...parts.keys()].map(extension))) {
    if (!known.has(ext) && PICTURES[ext]) root.prepend(add('Default', 'Extension', ext, PICTURES[ext]));
  }
  for (const [path, type] of types) if (parts.has(path.slice(1))) root.append(add('Override', 'PartName', path, type));
  parts.set(CONTENT_TYPES, encode(toXml(doc)));
}

export function buildParts(deck, slides) {
  const parts = new Map(deck.parts);
  const typesDoc = parseXml(decode(parts.get(CONTENT_TYPES)));
  const types = new Map(all(typesDoc, 'Override').map(el => [el.getAttribute('PartName'), el.getAttribute('ContentType')]));

  const kept = new Set(slides.map(slide => slide.path));
  for (const { type, target } of partRels(deck, deck.main)) if (type === 'slide' && !kept.has(target)) parts.delete(target);

  let n = 0;
  const placed = slides.map(slide => {
    if (slide.path) return slide;
    do n++; while (deck.parts.has(`ppt/slides/slide${n}.xml`));
    const path = `ppt/slides/slide${n}.xml`;
    types.set(`/${path}`, SLIDE_TYPE);
    return { ...slide, path, rels: slide.rels.map(rel => ownPart(parts, types, rel)) };
  });
  for (const { path, xml } of placed) parts.set(path, encode(xml)); // All must exist before links are checked.
  for (const { path, xml, rels } of placed.map(slide => dropDeadLinks(slide, parts))) {
    parts.set(path, encode(xml));
    parts.set(relsPath(path), encode(writeRels(rels)));
  }
  writeSlideList(deck, parts, placed);
  dropUnused(parts);
  writeTypes(parts, typesDoc, types);
  return parts;
}

export async function savePptx(deck, slides) {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const parts = buildParts(deck, slides);
  zip.file(CONTENT_TYPES, parts.get(CONTENT_TYPES)); // Programs expect this part first.
  for (const [path, bytes] of parts) if (path !== CONTENT_TYPES) zip.file(path, bytes);
  return zip.generateAsync({
    type: 'blob', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  });
}
