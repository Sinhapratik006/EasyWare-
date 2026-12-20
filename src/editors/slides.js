// Reads a slide into simple shapes the browser can draw, and changes its XML. Sizes are in points.
//
// The drawing is close to PowerPoint's but not the same: effects, charts and SmartArt are not drawn.
// They stay in the file. A shape's "id" is its position in the slide's XML, such as "2", or "2.0" inside a group.
import { layoutOf, partRels, partXml, pictureUrl } from './pptx.js';
import { REL, all, child, escapeXml, fragment, kids, number, parseXml, toXml } from './xml.js';

const EMU = 12700;
const SHAPES = ['sp', 'pic', 'grpSp', 'graphicFrame', 'cxnSp', 'AlternateContent', 'contentPart'];
const FILLS = ['noFill', 'solidFill', 'gradFill', 'blipFill', 'pattFill', 'grpFill'];
const PRESETS = { black: '000000', white: 'FFFFFF', red: 'FF0000', green: '008000', blue: '0000FF', yellow: 'FFFF00', gray: '808080', orange: 'FFA500' };

const treeOf = doc => child(doc.documentElement, 'cSld', 'spTree');
const shapesIn = el => [...el.children].filter(kid => SHAPES.includes(kid.localName));
const find = (doc, id) => id.split('.').reduce((at, i) => shapesIn(at)[i], treeOf(doc));
const placeholder = shape => child(kids(shape).find(el => /^nv\w*Pr$/.test(el.localName)), 'nvPr', 'ph');
const frameOf = shape => child(shape, 'spPr', 'xfrm') ?? child(shape, 'grpSpPr', 'xfrm') ?? child(shape, 'xfrm');

// ---- Colors ----

function adjust(hex, el) {
  let rgb = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  let alpha = 1;
  for (const { localName: name, ...rest } of kids(el).map(kid => ({ localName: kid.localName, value: number(kid, 'val') / 100000 }))) {
    const { value } = rest;
    if (name === 'alpha') alpha = value;
    if (name === 'shade') rgb = rgb.map(c => c * value);
    if (name === 'tint') rgb = rgb.map(c => 1 - (1 - c) * value);
    if (name === 'lumMod' || name === 'lumOff') {
      const light = (Math.max(...rgb) + Math.min(...rgb)) / 2;
      const next = Math.min(1, Math.max(0, name === 'lumMod' ? light * value : light + value));
      // Move every channel toward black or white by the same share, which keeps the hue.
      rgb = rgb.map(c => (next <= light ? c * (next / (light || 1)) : 1 - (1 - c) * ((1 - next) / (1 - light || 1))));
    }
  }
  const channels = rgb.map(c => Math.round(Math.min(1, Math.max(0, c)) * 255));
  return alpha < 1 ? `rgba(${channels.join(', ')}, ${alpha})` : `#${channels.map(c => c.toString(16).padStart(2, '0')).join('')}`;
}

// "holder" is an element with a color inside. "own" replaces the theme's placeholder color.
function colorIn(holder, scheme, own) {
  const el = kids(holder).find(kid => /Clr$/.test(kid.localName));
  if (!el) return null;
  const name = el.getAttribute('val') ?? '';
  if (el.localName === 'schemeClr' && name === 'phClr') return own ?? null;
  const hex = {
    srgbClr: name, sysClr: el.getAttribute('lastClr') ?? (name === 'window' ? 'FFFFFF' : '000000'), schemeClr: scheme[name], prstClr: PRESETS[name],
  }[el.localName];
  return /^[0-9a-f]{6}$/i.test(hex ?? '') ? adjust(hex, el) : '#808080';
}

function schemeOf(theme, master, slide) {
  const colors = Object.fromEntries(kids(all(theme, 'clrScheme')[0]).map(({ localName, firstElementChild: value }) =>
    [localName, value?.getAttribute('lastClr') ?? value?.getAttribute('val')]));
  const map = child(slide.documentElement, 'clrMapOvr', 'overrideClrMapping') ?? child(master?.documentElement, 'clrMap');
  return { ...colors, ...Object.fromEntries([...(map?.attributes ?? [])].map(({ name, value }) => [name, colors[value]])) };
}

// A CSS background, null for "no fill", or undefined when nothing is set here.
function fillIn(holder, context, own) {
  const fill = kids(holder).find(el => FILLS.includes(el.localName));
  if (!fill || fill.localName === 'grpFill') return undefined;
  if (fill.localName === 'noFill') return null;
  if (fill.localName === 'solidFill') return colorIn(fill, context.scheme, own);
  if (fill.localName === 'pattFill') return colorIn(child(fill, 'bgClr'), context.scheme, own);
  if (fill.localName === 'gradFill') {
    const stops = all(fill, 'gs').map(stop => [number(stop, 'pos') / 1000, colorIn(stop, context.scheme, own)]).sort((a, b) => a[0] - b[0]);
    const angle = number(child(fill, 'lin'), 'ang', 5400000) / 60000 + 90;
    return stops.length ? `linear-gradient(${angle}deg, ${stops.map(([at, color]) => `${color} ${at}%`).join(', ')})` : undefined;
  }
  const url = pictureUrl(context.deck, context.target(child(fill, 'blip')?.getAttributeNS(REL, 'embed')));
  return url ? `center / 100% 100% no-repeat url("${url}")` : undefined;
}

// ---- Text ----

const TEXT_STYLES = { title: 'titleStyle', ctrTitle: 'titleStyle', body: 'bodyStyle', subTitle: 'bodyStyle', obj: 'bodyStyle' };
const ALIGN = { ctr: 'center', r: 'right', just: 'justify', dist: 'justify' };

// The first source that sets something wins.
const firstOf = (sources, read) => sources.filter(Boolean).map(read).find(value => value !== undefined && value !== null);

// The shape's theme color (textColor) comes after the shape's own styles and before the presentation's.
function readRun(el, styles, context) {
  const attribute = name => firstOf(styles, style => style.getAttribute(name));
  const colorFrom = list => firstOf(list, style => colorIn(child(style, 'solidFill'), context.scheme));
  const on = name => ['1', 'true'].includes(attribute(name));
  const face = firstOf(styles, style => child(style, 'latin')?.getAttribute('typeface')) ?? '+mn-lt';
  const font = /^\+m[jn]-/.test(face) ? context.fonts[face.startsWith('+mj') ? 'major' : 'minor'] : face;
  return {
    text: el.localName === 'br' ? '\n' : child(el, 't')?.textContent ?? '',
    size: Number(attribute('sz') ?? 1800) / 100, bold: on('b'), italic: on('i'), underline: !['none', undefined].includes(attribute('u')),
    color: colorFrom(styles.slice(0, context.ownStyles)) ?? context.textColor ?? colorFrom(styles) ?? '#000000',
    font: (font || 'Arial').replace(/["\\]/g, ''),
  };
}

// "lists" are the places that list formatting is inherited from, nearest first.
function readParagraphs(body, lists, context) {
  const counters = [];
  return kids(body, 'p').map(p => {
    const own = child(p, 'pPr');
    const lvl = number(own, 'lvl');
    const levels = [own, ...lists.map(list => child(list, `lvl${lvl + 1}pPr`) ?? child(list, 'defPPr'))];
    const pick = read => firstOf(levels, read);
    const defaults = levels.map(level => child(level, 'defRPr'));
    const runs = kids(p).filter(el => ['r', 'br', 'fld'].includes(el.localName)).map(el => readRun(el, [child(el, 'rPr'), ...defaults], context));
    const base = runs[0] ?? readRun(p, [child(p, 'endParaRPr'), ...defaults], context);

    const bullet = pick(level => kids(level).find(el => ['buNone', 'buChar', 'buAutoNum', 'buBlip'].includes(el.localName)));
    const numbered = bullet?.localName === 'buAutoNum' && runs.length > 0;
    counters.length = lvl + 1;
    counters[lvl] = numbered ? (counters[lvl] || number(bullet, 'startAt', 1) - 1) + 1 : 0;
    const line = child(pick(level => child(level, 'lnSpc')), 'spcPct');
    const before = pick(level => child(level, 'spcBef'));
    return {
      runs, base, align: ALIGN[pick(level => level.getAttribute('algn'))] ?? 'left',
      left: Number(pick(level => level.getAttribute('marL')) ?? 0) / EMU, indent: Number(pick(level => level.getAttribute('indent')) ?? 0) / EMU,
      bullet: !runs.length ? '' : numbered ? `${counters[lvl]}.` : bullet?.localName === 'buChar' ? bullet.getAttribute('char') : '',
      line: number(line, 'val', 100000) / 100000,
      before: child(before, 'spcPts') ? number(child(before, 'spcPts'), 'val') / 100 : (number(child(before, 'spcPct'), 'val') / 100000) * base.size,
    };
  });
}

const paragraphText = p => kids(p).map(el => (el.localName === 'br' ? '\n' : ['r', 'fld'].includes(el.localName) ? child(el, 't')?.textContent ?? '' : '')).join('');
const bodyText = body => kids(body, 'p').map(paragraphText).join('\n');

// ---- Shapes ----

const sameKind = type => ({ ctrTitle: 'title', subTitle: 'body', obj: 'body' }[type] ?? type);

// The placeholder on a layout or master that another placeholder takes its position and style from.
function parentHolder(doc, ph, onMaster) {
  if (!doc || !ph) return undefined;
  const type = el => el.getAttribute('type') ?? 'obj';
  const shapes = kids(treeOf(doc), 'sp').filter(placeholder);
  const exact = !onMaster && ph.hasAttribute('idx') && shapes.find(shape => placeholder(shape).getAttribute('idx') === ph.getAttribute('idx'));
  return exact || shapes.find(shape => type(placeholder(shape)) === type(ph))
    || (onMaster || sameKind(type(ph)) === 'title' ? shapes.find(shape => sameKind(type(placeholder(shape))) === sameKind(type(ph))) : undefined);
}

// "outer" places the contents of a group.
function rectOf(frame, outer) {
  const off = child(frame, 'off');
  const ext = child(frame, 'ext');
  if (!off || !ext) return null;
  const raw = { x: number(off, 'x') / EMU, y: number(off, 'y') / EMU, w: number(ext, 'cx') / EMU, h: number(ext, 'cy') / EMU };
  return outer ? { x: outer.x + (raw.x - outer.fromX) * outer.sx, y: outer.y + (raw.y - outer.fromY) * outer.sy, w: raw.w * outer.sx, h: raw.h * outer.sy } : raw;
}

function readGroup(shape, id, context, outer) {
  const frame = frameOf(shape);
  const rect = rectOf(frame, outer);
  const from = child(frame, 'chOff');
  const span = child(frame, 'chExt');
  const inner = rect ? {
    x: rect.x, y: rect.y, fromX: number(from, 'x') / EMU, fromY: number(from, 'y') / EMU,
    sx: rect.w / (number(span, 'cx') / EMU || rect.w || 1), sy: rect.h / (number(span, 'cy') / EMU || rect.h || 1),
  } : outer;
  const parts = shapesIn(shape).flatMap((kid, i) => readShape(kid, `${id}.${i}`, context, inner));
  return rect && !outer ? [{ id, kind: 'group', label: 'Group', rect, turn: 0 }, ...parts] : parts;
}

function readTable(table, context) {
  return {
    kind: 'table', label: 'Table', columns: all(table, 'gridCol').map(col => number(col, 'w') / EMU),
    rows: kids(table, 'tr').map(row => ({
      h: number(row, 'h') / EMU,
      cells: kids(row, 'tc').map(cell => ({
        hidden: cell.getAttribute('hMerge') === '1' || cell.getAttribute('vMerge') === '1',
        colSpan: number(cell, 'gridSpan', 1), rowSpan: number(cell, 'rowSpan', 1), fill: fillIn(child(cell, 'tcPr'), context),
        text: bodyText(child(cell, 'txBody')), paragraphs: readParagraphs(child(cell, 'txBody'), [context.defaults], context),
      })),
    })),
  };
}

function readShape(shape, id, context, outer) {
  if (shape.localName === 'grpSp') return readGroup(shape, id, context, outer);
  if (shape.localName === 'AlternateContent') {
    const inner = [child(shape, 'Fallback'), child(shape, 'Choice')].filter(Boolean).flatMap(shapesIn)[0];
    const rect = inner && rectOf(frameOf(inner), outer);
    return rect ? [{ id, kind: 'other', label: 'Special object', rect, turn: 0, fixed: true, nested: Boolean(outer) }] : [];
  }

  const ph = placeholder(shape);
  const onLayout = parentHolder(context.layout, ph, false);
  const onMaster = parentHolder(context.master, (onLayout && placeholder(onLayout)) ?? ph, true);
  const chain = [shape, onLayout, onMaster].filter(Boolean);
  const frame = frameOf(shape);
  const rect = rectOf(frame, outer) ?? chain.map(el => rectOf(frameOf(el))).find(Boolean);
  if (!rect) return [];
  const common = { id, rect, turn: number(frame, 'rot') / 60000, nested: Boolean(outer) };

  if (shape.localName === 'graphicFrame') {
    const table = all(shape, 'tbl')[0];
    return [{ ...common, ...(table ? readTable(table, context) : { kind: 'other', label: all(shape, 'chart').length ? 'Chart' : 'Diagram or object' }) }];
  }

  const style = child(shape, 'style');
  const themed = name => colorIn(child(style, name), context.scheme);
  const styled = name => (number(child(style, name), 'idx') > 0 ? themed(name) : null);
  const line = child(shape, 'spPr', 'ln');
  const setFill = chain.map(el => fillIn(child(el, 'spPr'), context)).find(value => value !== undefined);
  const setLine = fillIn(line, context, themed('lnRef'));
  const stroke = setLine === undefined ? styled('lnRef') : setLine;
  common.fill = setFill === undefined ? styled('fillRef') : setFill;
  common.line = stroke && !/gradient|url/.test(stroke) ? { color: stroke, width: number(line, 'w', 12700) / EMU } : null;

  const geometry = child(shape, 'spPr', 'prstGeom')?.getAttribute('prst') ?? '';
  if (shape.localName === 'cxnSp' || geometry === 'line') {
    return [{ ...common, kind: 'line', label: 'Line', flip: ['flipH', 'flipV'].filter(name => frame?.getAttribute(name) === '1').length === 1 }];
  }
  if (shape.localName === 'pic') {
    const path = context.target(child(shape, 'blipFill', 'blip')?.getAttributeNS(REL, 'embed'));
    const crop = ['l', 't', 'r', 'b'].map(side => number(child(shape, 'blipFill', 'srcRect'), side) / 100000);
    return [{ ...common, kind: 'picture', label: 'Picture', src: pictureUrl(context.deck, path), crop }];
  }

  const body = child(shape, 'txBody');
  const text = bodyText(body);
  const type = ph?.getAttribute('type') ?? 'obj';
  const settings = chain.map(el => child(el, 'txBody', 'bodyPr'));
  const setting = name => firstOf(settings, el => el.getAttribute(name));
  const textStyle = child(context.master?.documentElement, 'txStyles', (ph && TEXT_STYLES[type]) ?? 'otherStyle');
  const ownLists = chain.map(el => child(el, 'txBody', 'lstStyle')).filter(Boolean);
  const lists = [...ownLists, textStyle, ph ? null : context.defaults].filter(Boolean);
  return [{
    ...common, kind: 'text', label: ph && /^(ctrT|t)itle$/.test(type) ? 'Title' : ph || text ? 'Text' : 'Shape', text,
    round: geometry === 'ellipse' ? '50%' : /^(round|flowChartAlternate)/.test(geometry) ? 'some' : '',
    prompt: ph && !text ? bodyText(child(onLayout, 'txBody')).split('\n')[0] || 'Add text' : '',
    paragraphs: readParagraphs(body, lists, { ...context, textColor: themed('fontRef'), ownStyles: ownLists.length + 2 }),
    textScale: number(child(body, 'bodyPr', 'normAutofit'), 'fontScale', 100000) / 100000,
    anchor: { ctr: 'center', b: 'flex-end' }[setting('anchor')] ?? 'flex-start', wrap: setting('wrap') !== 'none',
    inset: [['tIns', 45720], ['rIns', 91440], ['bIns', 45720], ['lIns', 91440]].map(([name, usual]) => Number(setting(name) ?? usual) / EMU),
  }];
}

// Returns { background, behind, shapes }. "behind" holds the shapes of the layout and master, which are not editable here.
export function viewSlide(deck, slide) {
  const doc = parseXml(slide.xml);
  const parentOf = (path, type) => path && partRels(deck, path).find(rel => rel.type === type)?.target;
  const paths = { layout: layoutOf(slide) };
  paths.master = parentOf(paths.layout, 'slideMaster');
  const [layout, master, theme] = [paths.layout, paths.master, parentOf(paths.master, 'theme')].map(path => (path ? partXml(deck, path) : null));
  const face = name => child(all(theme, name)[0], 'latin')?.getAttribute('typeface');
  const shared = {
    deck, layout, master, scheme: schemeOf(theme, master, doc), fonts: { major: face('majorFont'), minor: face('minorFont') },
    defaults: child(partXml(deck, deck.main).documentElement, 'defaultTextStyle'),
  };
  const from = rels => ({ ...shared, target: id => rels.find(rel => rel.id === id && !rel.external)?.target });
  const own = from(slide.rels);
  const levels = [
    { part: doc, context: own }, layout && { part: layout, context: from(partRels(deck, paths.layout)) }, master && { part: master, context: from(partRels(deck, paths.master)) },
  ];

  const backed = levels.find(level => level && child(level.part.documentElement, 'cSld', 'bg'));
  const bg = backed && child(backed.part.documentElement, 'cSld', 'bg');
  const background = (child(bg, 'bgPr') ? fillIn(child(bg, 'bgPr'), backed.context) : colorIn(child(bg, 'bgRef'), shared.scheme)) ?? '#ffffff';

  const shows = part => part?.documentElement.getAttribute('showMasterSp') !== '0';
  const decoration = (level, name) => (level ? shapesIn(treeOf(level.part)).flatMap((shape, i) =>
    (placeholder(shape) ? [] : readShape(shape, `${name}${i}`, { ...level.context, layout: null }))) : []);
  return {
    background,
    behind: shows(doc) ? [...(shows(layout) ? decoration(levels[2], 'master') : []), ...decoration(levels[1], 'layout')] : [],
    shapes: shapesIn(treeOf(doc)).flatMap((shape, i) => readShape(shape, String(i), own)),
  };
}

// ---- Changes. Each takes a slide's XML and returns new XML. ----

const change = (xml, edit) => {
  const doc = parseXml(xml);
  edit(doc);
  return toXml(doc);
};

// XML does not allow control characters.
const clean = text => text.replace(/[^\P{Cc}\t\n]|[\ufffe\uffff]/gu, '');

// Makes a paragraph with the formatting of another one.
function paragraphLike(model, doc, line) {
  const p = fragment(doc, '<a:p/>');
  if (child(model, 'pPr')) p.append(child(model, 'pPr').cloneNode(true));
  const look = kids(model).filter(el => ['r', 'fld'].includes(el.localName)).map(el => child(el, 'rPr')).find(Boolean) ?? child(model, 'endParaRPr');
  const lookAs = name => {
    const el = fragment(doc, `<a:${name}/>`);
    for (const { namespaceURI, name: key, value } of look?.attributes ?? []) el.setAttributeNS(namespaceURI, key, value);
    el.append(...kids(look).filter(kid => !/^hlink/.test(kid.localName)).map(kid => kid.cloneNode(true)));
    return el;
  };
  if (line) {
    const run = fragment(doc, '<a:r><a:t/></a:r>');
    run.firstElementChild.textContent = line;
    run.prepend(lookAs('rPr'));
    p.append(run);
  } else if (look) p.append(lookAs('endParaRPr'));
  return p;
}

// Paragraphs that did not change keep all their formatting. New ones copy the paragraph they replace.
function writeBody(body, text) {
  const old = kids(body, 'p');
  const oldLines = old.map(p => paragraphText(p).split('\n'));
  const lines = clean(text).split('\n');
  const same = (part, at) => part.every((line, i) => lines[at + i] === line);
  let [first, start, last, end] = [0, 0, old.length, lines.length];
  while (first < last && start + oldLines[first].length <= end && same(oldLines[first], start)) start += oldLines[first++].length;
  while (last > first && end - oldLines[last - 1].length >= start && same(oldLines[last - 1], end - oldLines[last - 1].length)) end -= oldLines[--last].length;

  const model = i => old[Math.min(first + i, Math.max(first, last - 1), old.length - 1)];
  const added = lines.slice(start, end).map((line, i) => paragraphLike(model(i), body.ownerDocument, line));
  const next = old[last] ?? null;
  old.slice(first, last).forEach(p => p.remove());
  added.forEach(p => body.insertBefore(p, next));
  if (!child(body, 'p')) body.append(fragment(body.ownerDocument, '<a:p/>'));
}

export const setText = (xml, id, text) => change(xml, doc => {
  const shape = find(doc, id);
  if (!child(shape, 'txBody')) {
    (child(shape, 'style') ?? child(shape, 'spPr')).after(fragment(doc, '<p:txBody><a:bodyPr anchor="ctr"/><a:lstStyle/><a:p><a:pPr algn="ctr"/></a:p></p:txBody>'));
  }
  writeBody(child(shape, 'txBody'), text);
});

export const setCell = (xml, id, row, column, text) => change(xml, doc => {
  writeBody(child(kids(kids(all(find(doc, id), 'tbl')[0], 'tr')[row], 'tc')[column], 'txBody'), text);
});

export const setRect = (xml, id, rect) => change(xml, doc => {
  const shape = find(doc, id);
  let frame = frameOf(shape);
  if (!frame) {
    frame = fragment(doc, '<a:xfrm><a:off/><a:ext/></a:xfrm>');
    child(shape, 'spPr').prepend(frame);
  }
  const set = (name, values) => Object.entries(values).forEach(([key, value]) => child(frame, name).setAttribute(key, String(Math.round(value * EMU))));
  set('off', { x: rect.x, y: rect.y });
  set('ext', { cx: Math.max(0, rect.w), cy: Math.max(0, rect.h) });
});

// style: { size, bold, italic, color, align }. Only the given settings change.
export const setStyle = (xml, id, { align, ...look }) => change(xml, doc => {
  for (const p of kids(child(find(doc, id), 'txBody'), 'p')) {
    if (align) {
      if (!child(p, 'pPr')) p.prepend(fragment(doc, '<a:pPr/>'));
      child(p, 'pPr').setAttribute('algn', align);
    }
    if (!Object.keys(look).length) continue;
    const runs = kids(p).filter(el => ['r', 'fld', 'br'].includes(el.localName));
    for (const run of runs) if (!child(run, 'rPr')) run.prepend(fragment(doc, '<a:rPr/>'));
    if (!child(p, 'endParaRPr')) p.append(fragment(doc, '<a:endParaRPr/>'));
    for (const el of [...runs.map(run => child(run, 'rPr')), child(p, 'endParaRPr')]) {
      if (look.size) el.setAttribute('sz', String(Math.round(look.size * 100)));
      if ('bold' in look) el.setAttribute('b', look.bold ? '1' : '0');
      if ('italic' in look) el.setAttribute('i', look.italic ? '1' : '0');
      if (look.color) {
        kids(el).filter(kid => FILLS.includes(kid.localName)).forEach(kid => kid.remove());
        const fill = fragment(doc, `<a:solidFill><a:srgbClr val="${look.color.slice(1).toUpperCase()}"/></a:solidFill>`);
        if (child(el, 'ln')) child(el, 'ln').after(fill);
        else el.prepend(fill);
      }
    }
  }
});

export const removeShape = (xml, id) => change(xml, doc => find(doc, id).remove());

const append = (xml, build) => change(xml, doc => {
  const tree = treeOf(doc);
  const id = Math.max(1, ...all(doc, 'cNvPr').map(el => number(el, 'id'))) + 1;
  tree.insertBefore(fragment(doc, build(id)), child(tree, 'extLst') ?? null);
});

const emu = value => Math.round(value * EMU);
const frameXml = ({ x, y, w, h }) => `<a:xfrm><a:off x="${emu(x)}" y="${emu(y)}"/><a:ext cx="${emu(w)}" cy="${emu(h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>`;

export const addTextBox = (xml, rect, text) => append(xml, id =>
  `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Text box ${id}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr>${frameXml(rect)}<a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square" rtlCol="0"/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US" sz="2400"/><a:t>${escapeXml(clean(text))}</a:t></a:r></a:p></p:txBody></p:sp>`);

export const addPictureShape = (xml, rect, relation, name) => append(xml, id =>
  `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="${escapeXml(clean(name))}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${relation}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${frameXml(rect)}</p:spPr></p:pic>`);

// The id of the shape added last, so it can be selected.
export const lastShapeId = xml => String(shapesIn(treeOf(parseXml(xml))).length - 1);
