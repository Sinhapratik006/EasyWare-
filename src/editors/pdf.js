// Opens, shows and saves PDF files in the browser. pdf.js draws the pages and pdf-lib writes the new file.
//
// A page is { id, doc, index, turn, w, h }: "doc" is a position in the list of open files, or null for an empty page.
// "turn" is the rotation added by the user. w and h are in points, before that turn.
// An element sits on a page: { id, page, type, x, y, w, h, ... }, measured from the top left before the user's turn.
import { dataUrlBytes } from './picture.js';

export const LINE_HEIGHT = 1.2;
const BASELINE = 0.93; // Where the baseline is in a line, as a share of the font size.
export const FONTS = {
  Helvetica: { css: 'Arial, Helvetica, sans-serif', names: ['Helvetica', 'Helvetica-Bold'] },
  Times: { css: '"Times New Roman", Times, serif', names: ['Times-Roman', 'Times-Bold'] },
  Courier: { css: '"Courier New", Courier, monospace', names: ['Courier', 'Courier-Bold'] },
};

let library;
const loadLibrary = () => {
  library ??= import('pdfjs-dist').then(pdfjs => {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
    return pdfjs;
  });
  return library;
};

export async function openPdf(file, doc) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const pdfjs = await loadLibrary();
  let pdf;
  try {
    pdf = await pdfjs.getDocument({
      data: bytes.slice(), // pdf.js takes this copy away from the page.
      cMapUrl: '/pdfjs/cmaps/', cMapPacked: true, standardFontDataUrl: '/pdfjs/standard_fonts/', wasmUrl: '/pdfjs/wasm/', iccUrl: '/pdfjs/iccs/',
    }).promise;
    const { PDFDocument } = await import('pdf-lib');
    await PDFDocument.load(bytes, { updateMetadata: false });
  } catch (cause) {
    const locked = cause.name === 'PasswordException' || /encrypted/i.test(cause.message);
    throw new Error(locked ? 'This PDF is locked. Save a copy without a password first.' : 'This file is damaged or is not a PDF.', { cause });
  }
  const pages = [];
  for (let index = 0; index < pdf.numPages; index++) {
    const { width, height } = (await pdf.getPage(index + 1)).getViewport({ scale: 1 });
    pages.push({ id: crypto.randomUUID(), doc, index, turn: 0, w: width, h: height });
  }
  return { file: { name: file.name, bytes, pdf }, pages };
}

// Starts drawing a page. Returns { done, cancel }.
export function drawPage(file, index, canvas, width) {
  let task;
  let cancelled = false;
  const done = (async () => {
    const page = await file.pdf.getPage(index + 1);
    if (cancelled) return false;
    const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    task = page.render({ canvas, viewport });
    try {
      await task.promise;
      return true;
    } catch (error) {
      if (cancelled) return false;
      throw error;
    }
  })();
  return { done, cancel: () => { cancelled = true; task?.cancel(); } };
}

// The upright lines of text on a page: [{ text, x, y, w, size, font }].
export async function findText(file, index) {
  const pdfjs = await loadLibrary();
  const page = await file.pdf.getPage(index + 1);
  const { transform } = page.getViewport({ scale: 1 });
  const { items, styles } = await page.getTextContent();
  const lines = [];
  for (const item of items) {
    if (!item.str) continue;
    const [a, b, c, d, x, baseline] = pdfjs.Util.transform(transform, item.transform);
    if (Math.abs(b) > 0.01 * Math.abs(a) || a <= 0 || d >= 0) continue;
    const size = Math.hypot(c, d);
    const last = lines.at(-1);
    const gap = last && x - (last.x + last.w);
    if (last && Math.abs(last.baseline - baseline) < size * 0.1 && Math.abs(last.size - size) < size * 0.1 && gap > -size * 0.2 && gap < size) {
      const space = gap > size * 0.15 && !/\s$/.test(last.text) && !/^\s/.test(item.str) ? ' ' : '';
      last.text += space + item.str;
      last.w = x + item.width - last.x;
    } else if (item.str.trim()) {
      const family = styles[item.fontName]?.fontFamily ?? '';
      const font = /mono/.test(family) ? 'Courier' : /sans/.test(family) ? 'Helvetica' : /serif/.test(family) ? 'Times' : 'Helvetica';
      lines.push({ text: item.str, x, baseline, w: item.width, size, font });
    }
  }
  return lines.map(({ baseline, ...line }) => ({ ...line, text: line.text.trimEnd(), y: baseline - line.size * BASELINE }));
}

// The main color behind a piece of text, and the color furthest from it, read from the drawn page.
export function sampleColors(canvas, pageWidth, { x, y, w, size }) {
  const scale = canvas.width / pageWidth;
  const box = [x * scale, y * scale, w * scale, size * LINE_HEIGHT * scale].map(Math.round);
  const { data } = canvas.getContext('2d').getImageData(box[0], box[1], Math.max(1, box[2]), Math.max(1, box[3]));
  const counts = new Map();
  for (let i = 0; i < data.length; i += 4) {
    const color = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
    counts.set(color, (counts.get(color) ?? 0) + 1);
  }
  const parts = color => [color >> 16, (color >> 8) & 255, color & 255];
  const hex = color => `#${color.toString(16).padStart(6, '0')}`;
  const back = [...counts].sort((p, q) => q[1] - p[1])[0][0];
  const distance = color => parts(color).reduce((sum, value, i) => sum + Math.abs(value - parts(back)[i]), 0);
  const front = [...counts.keys()].reduce((best, color) => (distance(color) > distance(best) ? color : best), back);
  return { back: hex(back), front: front === back ? '#000000' : hex(front) };
}

const cssFont = ({ font, bold, size }) => `${bold ? 'bold ' : ''}${size}px ${FONTS[font].css}`;

export function textSize(element) {
  const context = document.createElement('canvas').getContext('2d');
  context.font = cssFont(element);
  const lines = element.text.split('\n');
  return { w: Math.max(element.size, ...lines.map(line => context.measureText(line).width)), h: lines.length * element.size * LINE_HEIGHT };
}

// PDF's built-in fonts only cover Western European letters. Other text is saved as a sharp picture of itself.
function textPicture(element, { w, h }) {
  const scale = 4;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * scale);
  canvas.height = Math.ceil(h * scale);
  const context = canvas.getContext('2d');
  context.scale(scale, scale);
  context.font = cssFont(element);
  context.fillStyle = element.color;
  element.text.split('\n').forEach((line, i) => context.fillText(line, 0, (i * LINE_HEIGHT + BASELINE) * element.size));
  return { src: canvas.toDataURL('image/png'), w: canvas.width / scale, h: canvas.height / scale };
}

// Turns "upright, from the bottom left of the page as seen" into the page's own coordinates.
function uprightMatrix({ x, y, width, height }, rotation) {
  return {
    0: [1, 0, 0, 1, x, y], 90: [0, 1, -1, 0, x + width, y], 180: [-1, 0, 0, -1, x + width, y + height], 270: [0, -1, 1, 0, x, y + height],
  }[rotation];
}

export async function savePdf(files, pages, elements) {
  const lib = await import('pdf-lib');
  const { PDFDocument, BlendMode, LineCapStyle, concatTransformationMatrix, degrees, popGraphicsState, pushGraphicsState, rgb } = lib;
  const out = await PDFDocument.create();
  const color = hex => rgb(...[1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255));

  // Copying into a new file leaves deleted pages behind.
  const copies = new Map();
  for (const doc of new Set(pages.map(page => page.doc).filter(d => d !== null))) {
    const source = await PDFDocument.load(files[doc].bytes, { updateMetadata: false });
    const wanted = pages.filter(page => page.doc === doc);
    const copied = await out.copyPages(source, wanted.map(page => page.index));
    wanted.forEach((page, i) => copies.set(page.id, copied[i]));
    if (!out.getTitle() && source.getTitle()) out.setTitle(source.getTitle());
  }

  const fonts = new Map();
  const fontOf = async ({ font, bold }) => {
    const name = FONTS[font].names[bold ? 1 : 0];
    if (!fonts.has(name)) fonts.set(name, await out.embedFont(name));
    return fonts.get(name);
  };
  const pictures = new Map();
  const embed = async src => {
    if (!pictures.has(src)) pictures.set(src, await (src.startsWith('data:image/jpeg') ? out.embedJpg(dataUrlBytes(src)) : out.embedPng(dataUrlBytes(src))));
    return pictures.get(src);
  };

  for (const item of pages) {
    const page = item.doc === null ? out.addPage([item.w, item.h]) : out.addPage(copies.get(item.id));
    const rotation = ((page.getRotation().angle % 360) + 360) % 360;
    const drawn = elements.filter(element => element.page === item.id);
    if (drawn.length) {
      page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...uprightMatrix(page.getCropBox(), rotation)));
      const up = y => item.h - y;
      const box = ({ x, y, w, h }) => ({ x, y: up(y + h), width: w, height: h });

      for (const element of drawn) {
        if (element.type === 'cover') page.drawRectangle({ ...box(element), color: color(element.color) });
        if (element.type === 'highlight') page.drawRectangle({ ...box(element), color: color(element.color), blendMode: BlendMode.Multiply });
        if (element.type === 'picture') page.drawImage(await embed(element.src), box(element));
        if (element.type === 'drawing') {
          const at = element.points.map(([px, py]) => `${px * element.w} ${py * element.h}`);
          page.drawSvgPath(`M ${at[0]} L ${(at.length > 1 ? at.slice(1) : at).join(' L ')}`, {
            x: element.x, y: up(element.y), borderColor: color(element.color), borderWidth: element.thick, borderLineCap: LineCapStyle.Round,
          });
        }
        if (element.type === 'text') {
          if (element.cover) page.drawRectangle({ ...box(element.cover), color: color(element.cover.color) });
          if (!element.text.trim()) continue;
          const font = await fontOf(element);
          const lines = element.text.replace(/\t/g, '    ').split('\n');
          let plain = true;
          try {
            lines.forEach(line => font.encodeText(line));
          } catch {
            plain = false;
          }
          if (plain) {
            lines.forEach((line, i) => line && page.drawText(line, {
              x: element.x, y: up(element.y + (i * LINE_HEIGHT + BASELINE) * element.size), size: element.size, font, color: color(element.color),
            }));
          } else {
            const picture = textPicture(element, textSize(element));
            page.drawImage(await embed(picture.src), box({ ...element, w: picture.w, h: picture.h }));
          }
        }
      }
      page.pushOperators(popGraphicsState());
    }
    page.setRotation(degrees((rotation + item.turn) % 360));
  }
  return new Blob([await out.save()], { type: 'application/pdf' });
}
