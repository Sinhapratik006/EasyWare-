export const SIZES = [
  { id: 'youtube', label: 'YouTube thumbnail', w: 1280, h: 720 },
  { id: 'square', label: 'Square post', w: 1080, h: 1080 },
  { id: 'story', label: 'Story or Reel cover', w: 1080, h: 1920 },
  { id: 'x', label: 'X or LinkedIn image', w: 1600, h: 900 },
];

export const FONTS = ['Bangers', 'Anton', 'Comic Neue', 'Roboto', 'Merriweather'];

export const LAYOUTS = [
  { id: 'burst', label: 'Comic burst' },
  { id: 'split', label: 'Split' },
  { id: 'banner', label: 'Banner' },
  { id: 'center', label: 'Centered' },
];

export const DEFAULT_BRAND = { name: '', font: 'Bangers', background: '#4fc3f7', accent: '#ffd83d', text: '#141414' };

const INK = '#141414';

// White or black, whichever is easier to read on the color.
export function readableOn(hex) {
  const [r, g, b] = [1, 3, 5]
    .map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? INK : '#ffffff';
}

export function wrapLines(ctx, text, maxWidth) {
  const lines = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > maxWidth) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    if (line) lines.push(line);
  }
  return lines;
}

// Draws text as large as fits the box. "stroke" adds an outline behind the letters.
export function fitText(ctx, text, box, { font, color, stroke, maxSize, align = 'left', valign = 'middle' }) {
  if (!text.trim()) return;
  const weight = font === 'Bangers' || font === 'Anton' ? 400 : 700;
  let size = maxSize;
  let lines;
  for (; size > 12; size *= 0.94) {
    ctx.font = `${weight} ${size}px "${font}", sans-serif`;
    lines = wrapLines(ctx, text, box.w);
    if (lines.length * size * 1.12 <= box.h && lines.every(line => ctx.measureText(line).width <= box.w)) break;
  }

  const lineHeight = size * 1.12;
  const spare = box.h - lines.length * lineHeight;
  const top = box.y + (valign === 'top' ? 0 : valign === 'bottom' ? spare : spare / 2);
  const x = box.x + (align === 'center' ? box.w / 2 : 0);
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  lines.forEach((line, i) => {
    const y = top + (i + 0.5) * lineHeight;
    if (stroke) {
      ctx.lineJoin = 'round';
      ctx.lineWidth = size * 0.16;
      ctx.strokeStyle = stroke;
      ctx.strokeText(line, x, y);
    }
    ctx.fillStyle = color;
    ctx.fillText(line, x, y);
  });
}

// Fills the box with the image, cropping what does not fit.
export function coverImage(ctx, image, box, imageWidth = image.naturalWidth, imageHeight = image.naturalHeight, focus = 0.5) {
  const scale = Math.max(box.w / imageWidth, box.h / imageHeight);
  const sw = box.w / scale;
  const sh = box.h / scale;
  ctx.drawImage(image, (imageWidth - sw) * focus, (imageHeight - sh) / 2, sw, sh, box.x, box.y, box.w, box.h);
}

function halftone(ctx, w, h, color) {
  const step = Math.min(w, h) / 26;
  ctx.fillStyle = color;
  for (let y = 0; y * step < h; y++) {
    for (let x = 0; x * step < w; x++) {
      const radius = step * 0.36 * ((x * step) / w);
      ctx.beginPath();
      ctx.arc((x + (y % 2) / 2) * step, y * step, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function starburst(ctx, cx, cy, rx, ry, color, line) {
  const points = 18;
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const reach = i % 2 ? 0.8 : 1;
    const angle = (i / points) * Math.PI;
    ctx.lineTo(cx + Math.cos(angle) * rx * reach, cy + Math.sin(angle) * ry * reach);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = line;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.stroke();
}

function framed(ctx, box, line, draw) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(box.x, box.y, box.w, box.h);
  ctx.clip();
  draw();
  ctx.restore();
  ctx.lineWidth = line;
  ctx.strokeStyle = INK;
  ctx.strokeRect(box.x, box.y, box.w, box.h);
}

function drawMeme(ctx, { w, h, top, bottom, image }) {
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, w, h);
  if (image) coverImage(ctx, image, { x: 0, y: 0, w, h });
  const pad = w * 0.04;
  const style = { font: 'Anton', color: '#ffffff', stroke: '#000000', maxSize: h * 0.14, align: 'center' };
  fitText(ctx, top.toUpperCase(), { x: pad, y: pad, w: w - pad * 2, h: h * 0.26 }, { ...style, valign: 'top' });
  fitText(ctx, bottom.toUpperCase(), { x: pad, y: h * 0.74 - pad, w: w - pad * 2, h: h * 0.26 }, { ...style, valign: 'bottom' });
}

// Draws one design at full size. The same function makes previews (on a scaled context) and downloads.
export function drawDesign(ctx, design) {
  const { w, h, mode, layout, headline, subtext, image, brand } = design;
  if (mode === 'meme') return drawMeme(ctx, design);

  const { background, accent, text, font, name } = brand;
  const unit = Math.min(w, h);
  const pad = unit * 0.06;
  const line = unit * 0.009;
  const tall = h > w;

  ctx.fillStyle = background;
  ctx.fillRect(0, 0, w, h);
  if (!(image && layout !== 'split')) halftone(ctx, w, h, accent);

  const title = { font, maxSize: unit * 0.3 };
  const small = { font, maxSize: unit * 0.075 };

  if (layout === 'split') {
    const picture = tall ? { x: 0, y: 0, w, h: h * 0.5 } : { x: w * 0.55, y: 0, w: w * 0.45, h };
    const copy = tall
      ? { x: pad, y: h * 0.5 + pad, w: w - pad * 2, h: h * 0.5 - pad * 2 }
      : { x: pad, y: pad, w: w * 0.55 - pad * 2, h: h - pad * 2 };
    framed(ctx, picture, line, () => {
      ctx.fillStyle = accent;
      ctx.fillRect(picture.x, picture.y, picture.w, picture.h);
      if (image) coverImage(ctx, image, picture);
      else starburst(ctx, picture.x + picture.w / 2, picture.y + picture.h / 2, picture.w * 0.42, picture.h * 0.34, background, line);
    });
    fitText(ctx, headline, { ...copy, h: copy.h * (subtext ? 0.74 : 0.9) }, { ...title, color: text });
    fitText(ctx, subtext, { ...copy, y: copy.y + copy.h * 0.76, h: copy.h * 0.14 }, { ...small, color: text });
  } else if (layout === 'burst') {
    if (image) coverImage(ctx, image, { x: 0, y: 0, w, h });
    const cy = image ? h * 0.64 : h * 0.47;
    const rx = w * 0.49;
    const ry = image ? h * 0.33 : h * 0.43;
    starburst(ctx, w / 2, cy, rx, ry, accent, line * 1.6);
    const on = readableOn(accent);
    fitText(ctx, headline, { x: w / 2 - rx * 0.6, y: cy - ry * 0.52, w: rx * 1.2, h: ry * (subtext ? 0.78 : 1.04) }, { ...title, color: on, align: 'center' });
    fitText(ctx, subtext, { x: w / 2 - rx * 0.5, y: cy + ry * 0.28, w: rx, h: ry * 0.26 }, { ...small, color: on, align: 'center' });
  } else if (layout === 'banner') {
    if (image) coverImage(ctx, image, { x: 0, y: 0, w, h });
    const box = { x: pad, y: h * 0.56, w: w - pad * 2, h: h * 0.34 };
    ctx.fillStyle = INK;
    ctx.fillRect(box.x + line * 2, box.y + line * 2, box.w, box.h);
    ctx.fillStyle = accent;
    ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.lineWidth = line;
    ctx.strokeStyle = INK;
    ctx.strokeRect(box.x, box.y, box.w, box.h);
    const on = readableOn(accent);
    const inner = { x: box.x + pad * 0.6, y: box.y + pad * 0.3, w: box.w - pad * 1.2, h: box.h - pad * 0.6 };
    fitText(ctx, headline, { ...inner, h: inner.h * (subtext ? 0.7 : 1) }, { ...title, color: on });
    fitText(ctx, subtext, { ...inner, y: inner.y + inner.h * 0.74, h: inner.h * 0.26 }, { ...small, color: on });
  } else {
    if (image) {
      coverImage(ctx, image, { x: 0, y: 0, w, h });
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fillRect(0, 0, w, h);
    }
    const stroke = readableOn(accent) === INK ? INK : '#ffffff';
    fitText(ctx, headline, { x: pad, y: h * 0.14, w: w - pad * 2, h: h * 0.56 }, { ...title, color: accent, stroke, align: 'center' });
    fitText(ctx, subtext, { x: pad, y: h * 0.72, w: w - pad * 2, h: h * 0.14 }, { ...small, color: '#ffffff', stroke: INK, align: 'center' });
  }

  if (name) {
    ctx.font = `700 ${unit * 0.035}px "Comic Neue", sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const width = ctx.measureText(name).width + unit * 0.04;
    ctx.fillStyle = INK;
    ctx.fillRect(0, h - unit * 0.065, width, unit * 0.065);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(name, unit * 0.02, h - unit * 0.031);
  }
}

// Canvas text needs its font loaded first.
export const loadFonts = names =>
  Promise.all(names.map(name => document.fonts.load(`${name === 'Bangers' || name === 'Anton' ? 400 : 700} 40px "${name}"`)));
