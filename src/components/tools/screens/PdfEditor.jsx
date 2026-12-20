'use client';

import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { FONTS, LINE_HEIGHT, drawPage, findText, openPdf, sampleColors, savePdf, textSize } from '../../../editors/pdf';
import { readPicture } from '../../../editors/picture';
import { Field, Panel, download } from '../../creator/shared';
import { Box, ColorInput, FileButton, useHistory, useWidth } from './editor';

const EMPTY = { pages: [], elements: [] };
const A4 = { w: 595, h: 842 };
const PICTURES = 'image/png,image/jpeg,image/webp';
const NAMES = { text: 'Text', cover: 'Cover', highlight: 'Highlight', picture: 'Picture', drawing: 'Drawing' };

// One page as a picture. It is drawn when it first comes near the screen.
function PageImage({ file, page, width, canvasRef, onDrawn }) {
  const own = useRef(null);
  const ref = canvasRef ?? own;
  const pixels = Math.round(width * Math.min(2, window.devicePixelRatio || 1));

  useEffect(() => {
    if (!file || !pixels) return undefined;
    let drawing;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      drawing = drawPage(file, page.index, ref.current, pixels);
      drawing.done.then(finished => finished && onDrawn?.(page.id), () => toast.error('A page could not be shown.', { id: 'page' }));
    }, { rootMargin: '300px' });
    observer.observe(ref.current);
    return () => {
      observer.disconnect();
      drawing?.cancel();
    };
  }, [file, page.id, page.index, pixels, ref, onDrawn]);

  return <canvas ref={ref} className="block w-full h-full bg-white" />;
}

// Rotates its contents by the user's quarter turns and takes up the right space on screen.
function Turned({ page, scale, children }) {
  const sideways = page.turn % 180 !== 0;
  const [w, h] = [page.w * scale, page.h * scale];
  return (
    <div className="relative mx-auto shrink-0" style={{ width: sideways ? h : w, height: sideways ? w : h }}>
      <div className="absolute" style={{ width: w, height: h, left: '50%', top: '50%', transform: `translate(-50%, -50%) rotate(${page.turn}deg)` }}>{children}</div>
    </div>
  );
}

function Drawing({ element, scale }) {
  const at = element.points.map(([x, y]) => `${x * element.w * scale},${y * element.h * scale}`);
  return (
    <svg className="absolute inset-0 w-full h-full overflow-visible pointer-events-none" aria-hidden="true">
      <polyline points={(at.length > 1 ? at : [at[0], at[0]]).join(' ')} fill="none" stroke={element.color} strokeWidth={element.thick * scale} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ElementView({ element, scale }) {
  if (element.type === 'cover') return <div className="w-full h-full" style={{ background: element.color }} />;
  if (element.type === 'highlight') return <div className="w-full h-full" style={{ background: element.color, mixBlendMode: 'multiply' }} />;
  if (element.type === 'picture') return <img src={element.src} alt="" draggable={false} className="w-full h-full" />;
  if (element.type === 'drawing') return <Drawing element={element} scale={scale} />;
  return (
    <div className="whitespace-pre" style={{
      color: element.color, fontFamily: FONTS[element.font].css, fontWeight: element.bold ? 700 : 400, fontSize: element.size * scale, lineHeight: LINE_HEIGHT,
    }}>{element.text}</div>
  );
}

// Catches the pointer while the user draws, and returns the finished line as an element.
function DrawLayer({ page, scale, color, thick, onDone }) {
  const [points, setPoints] = useState(null);

  // offsetX and offsetY follow the page's rotation.
  const point = e => [e.nativeEvent.offsetX / scale, e.nativeEvent.offsetY / scale];
  const finish = () => {
    if (!points) return;
    const [xs, ys] = [0, 1].map(i => points.map(p => p[i]));
    const [x, y] = [Math.min(...xs), Math.min(...ys)];
    const [w, h] = [Math.max(1, Math.max(...xs) - x), Math.max(1, Math.max(...ys) - y)];
    setPoints(null);
    onDone({ type: 'drawing', x, y, w, h, color, thick, points: points.map(p => [(p[0] - x) / w, (p[1] - y) / h]) });
  };

  return (
    <div className="absolute inset-0 z-20 cursor-crosshair touch-none" onPointerCancel={() => setPoints(null)} onPointerUp={finish}
      onPointerDown={e => {
        e.currentTarget.setPointerCapture(e.pointerId);
        setPoints([point(e)]);
      }}
      onPointerMove={e => points && setPoints([...points, point(e)])}>
      {points && <Drawing element={{ points, w: 1, h: 1, color, thick }} scale={scale} />}
      <span className="sr-only">Drawing area for this page, {Math.round(page.w)} by {Math.round(page.h)} points</span>
    </div>
  );
}

function Settings({ element, onChange, onRemove }) {
  const set = key => value => onChange({ [key]: value }, `${element.id}-${key}`);
  return (
    <Panel title={NAMES[element.type]} actions={<button onClick={onRemove} className="btn btn-text text-(--danger)">Delete</button>}>
      {element.type === 'text' && (
        <div className="space-y-4">
          <Field label="Text" rows={3} value={element.text} onChange={set('text')} hint={element.cover ? 'Empty the box to hide the old text.' : undefined} />
          <div className="grid grid-cols-2 gap-4">
            <Field label="Font" value={element.font} onChange={set('font')} options={Object.keys(FONTS)} />
            <Field label="Size" type="number" min={4} max={300} step="any" value={element.size} onChange={value => Number(value) >= 1 && Number(value) <= 300 && set('size')(Number(value))} />
            <ColorInput label="Color" value={element.color} onChange={set('color')} />
            <label className="flex items-center gap-2 self-end h-10 font-bold"><input type="checkbox" checked={element.bold} onChange={e => set('bold')(e.target.checked)} /> Bold</label>
          </div>
        </div>
      )}
      {element.type !== 'text' && element.type !== 'picture' && <ColorInput label="Color" value={element.color} onChange={set('color')} />}
      {element.type === 'drawing' && (
        <Field className="mt-4" label="Thickness" type="range" min={0.5} max={12} step={0.5} value={element.thick} onChange={value => set('thick')(Number(value))} />
      )}
      {(element.type === 'cover' || element.cover) && (
        <p className="mt-3 text-sm font-bold text-(--danger)">This only hides what is under it. The old text stays in the file and can be found, so do not use it for private details.</p>
      )}
      <p className="mt-3 text-sm text-(--muted)">Drag to move, or use the arrow keys.</p>
    </Panel>
  );
}

export default function PdfEditor() {
  const { now: { pages, elements }, change, undo, redo, canUndo, canRedo, reset } = useHistory(EMPTY);
  const [files, setFiles] = useState([]);
  const [pageId, setPageId] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [mode, setMode] = useState(null); // null, 'draw' or 'retype'
  const [found, setFound] = useState(null); // { page, lines }
  const [drawnPage, setDrawnPage] = useState(null);
  const [pen, setPen] = useState('#1a3fa0');
  const [busy, setBusy] = useState('');
  const [stage, stageWidth] = useWidth();
  const canvas = useRef(null);

  const at = Math.max(0, pages.findIndex(page => page.id === pageId));
  const page = pages[at];
  const selected = elements.find(element => element.id === selectedId && element.page === page?.id);
  const file = page && page.doc !== null ? files[page.doc] : null;
  const scale = page && stageWidth ? Math.min(1.6, stageWidth / (page.turn % 180 ? page.h : page.w)) : 0;

  const work = async (name, task) => {
    setBusy(name);
    try {
      await task();
    } catch (error) {
      console.error(error);
      toast.error(error.message || 'Something went wrong.');
    } finally {
      setBusy('');
    }
  };

  const open = (picked, adding) => work('Opening…', async () => {
    const start = adding ? files.length : 0;
    const opened = [];
    for (const one of picked) opened.push(await openPdf(one, start + opened.length));
    const newPages = opened.flatMap(o => o.pages);
    const newFiles = opened.map(o => o.file);
    if (adding) {
      setFiles([...files, ...newFiles]);
      change(doc => ({ ...doc, pages: [...doc.pages, ...newPages] }));
    } else {
      files.forEach(old => old.pdf.loadingTask.destroy());
      setFiles(newFiles);
      reset({ pages: newPages, elements: [] });
    }
    show(newPages[0].id);
  });

  const show = id => {
    setPageId(id);
    setSelectedId(null);
    setMode(null);
  };

  const add = element => {
    const id = crypto.randomUUID();
    change(doc => ({ ...doc, elements: [...doc.elements, { ...element, id, page: page.id }] }));
    setSelectedId(id);
  };
  const addText = () => {
    const text = { type: 'text', text: 'New text', font: 'Helvetica', size: 18, color: '#000000', bold: false };
    setMode(null);
    add({ ...text, ...textSize(text), x: page.w * 0.1, y: page.h * 0.1 });
  };
  const addBox = (type, color) => {
    setMode(null);
    add({ type, color, x: page.w * 0.2, y: page.h * 0.2, w: page.w * 0.35, h: 24 });
  };
  const addPicture = ([picked]) => work('Adding…', async () => {
    const picture = await readPicture(picked);
    const fit = Math.min((page.w * 0.5) / picture.w, (page.h * 0.5) / picture.h, 1);
    setMode(null);
    add({ type: 'picture', src: picture.src, x: page.w * 0.25, y: page.h * 0.25, w: picture.w * fit, h: picture.h * fit });
  });

  const update = (id, fields, tag) => change(doc => ({
    ...doc, elements: doc.elements.map(element => {
      if (element.id !== id) return element;
      const next = { ...element, ...fields };
      return next.type === 'text' ? { ...next, ...textSize(next) } : next;
    }),
  }), tag);
  const remove = id => change(doc => ({ ...doc, elements: doc.elements.filter(element => element.id !== id) }));

  const startRetype = () => work('Finding text…', async () => {
    const lines = await findText(file, page.index);
    if (!lines.length) throw new Error('No upright text was found on this page. It may be sideways, or a scan. Use “Cover up” and “Add text” instead.');
    setSelectedId(null);
    setFound({ page: page.id, lines });
    setMode('retype');
  });
  const retype = line => {
    const { back, front } = sampleColors(canvas.current, page.w, line);
    const text = { type: 'text', text: line.text, font: line.font, size: Math.round(line.size * 10) / 10, color: front, bold: false };
    setMode(null);
    add({ ...text, ...textSize(text), x: line.x, y: line.y, cover: { x: line.x - 1, y: line.y - 1, w: line.w + 2, h: line.size * LINE_HEIGHT + 2, color: back } });
  };

  const movePage = by => change(doc => {
    const next = [...doc.pages];
    const [moved] = next.splice(at, 1);
    next.splice(at + by, 0, moved);
    return { ...doc, pages: next };
  });
  const turnPage = () => change(doc => ({ ...doc, pages: doc.pages.map(p => (p.id === page.id ? { ...p, turn: (p.turn + 90) % 360 } : p)) }));
  const deletePage = () => {
    show((pages[at + 1] ?? pages[at - 1]).id);
    change(doc => ({ pages: doc.pages.filter(p => p.id !== page.id), elements: doc.elements.filter(element => element.page !== page.id) }));
  };
  const addPage = () => {
    const empty = { id: crypto.randomUUID(), doc: null, index: 0, turn: 0, ...(page ? { w: page.w, h: page.h } : A4) };
    change(doc => ({ ...doc, pages: [...doc.pages.slice(0, at + 1), empty, ...doc.pages.slice(at + 1)] }));
    show(empty.id);
  };

  const save = () => work('Saving…', async () => {
    const name = files[0]?.name.replace(/\.pdf$/i, '') || 'document';
    download(await savePdf(files, pages, elements), `${name}-edited.pdf`);
  });

  if (!page) {
    return (
      <Panel>
        <div className="flex flex-wrap gap-3">
          <FileButton accept="application/pdf" multiple onFiles={picked => open(picked, false)} disabled={Boolean(busy)} className="btn-primary">{busy || 'Open PDF'}</FileButton>
          <button onClick={addPage} disabled={Boolean(busy)} className="btn btn-secondary">Start with an empty page</button>
        </div>
        <p className="mt-3 text-sm text-(--muted)">Choose several PDFs to join them. Your files stay in this browser and are not uploaded.</p>
      </Panel>
    );
  }

  return (
    <div className="space-y-5">
      <Panel>
        <div className="flex flex-wrap gap-2">
          <button onClick={addText} className="btn btn-secondary">Add text</button>
          <button onClick={mode === 'retype' ? () => setMode(null) : startRetype} disabled={!file || Boolean(busy) || drawnPage !== page.id} aria-pressed={mode === 'retype'} className="btn btn-secondary">Change text</button>
          <button onClick={() => { setSelectedId(null); setMode(mode === 'draw' ? null : 'draw'); }} aria-pressed={mode === 'draw'} className="btn btn-secondary">Draw or sign</button>
          <button onClick={() => addBox('highlight', '#fff176')} className="btn btn-secondary">Highlight</button>
          <button onClick={() => addBox('cover', '#ffffff')} className="btn btn-secondary">Cover up</button>
          <FileButton accept={PICTURES} onFiles={addPicture} disabled={Boolean(busy)}>Add picture</FileButton>
          <button onClick={undo} disabled={!canUndo} className="btn btn-text">Undo</button>
          <button onClick={redo} disabled={!canRedo} className="btn btn-text">Redo</button>
          <button onClick={save} disabled={Boolean(busy)} className="btn btn-primary sm:ml-auto">{busy || 'Download PDF'}</button>
        </div>
        {mode === 'draw' && (
          <div className="flex flex-wrap items-end gap-4 mt-4">
            <div className="w-24"><ColorInput label="Pen" value={pen} onChange={setPen} /></div>
            <p className="pb-2 font-bold">Draw on the page. Each line can be moved or deleted later.</p>
            <button onClick={() => setMode(null)} className="btn btn-secondary">Done</button>
          </div>
        )}
        {mode === 'retype' && <p role="status" className="mt-4 font-bold">Choose a line of text on the page to change it.</p>}
      </Panel>

      <div className="grid grid-cols-1 lg:grid-cols-[150px_minmax(0,1fr)_280px] gap-5 items-start">
        <nav aria-label="Pages" className="flex lg:flex-col gap-3 p-2 overflow-auto lg:max-h-[80vh]">
          {pages.map((p, i) => (
            <button key={p.id} onClick={() => show(p.id)} aria-current={p.id === page.id ? 'page' : undefined} aria-label={`Page ${i + 1}`}
              className={`shrink-0 p-1.5 border-2 bg-(--surface) text-sm font-bold ${p.id === page.id ? 'border-(--primary)' : 'border-(--border)'}`}>
              <Turned page={p} scale={100 / Math.max(p.w, p.h)}>
                <PageImage file={p.doc === null ? null : files[p.doc]} page={p} width={(100 * p.w) / Math.max(p.w, p.h)} />
              </Turned>
              {i + 1}
            </button>
          ))}
        </nav>

        <div ref={stage} className="min-w-0">
          {scale > 0 && (
            <div onPointerDown={() => setSelectedId(null)}>
              <Turned page={page} scale={scale}>
                <div className="relative isolate w-full h-full overflow-hidden border border-(--ink) box-content">
                  <PageImage key={page.id} file={file} page={page} width={page.w * scale} canvasRef={canvas} onDrawn={setDrawnPage} />
                  {elements.filter(e => e.page === page.id && e.cover).map(({ id, cover }) => (
                    <div key={id} className="absolute" style={{ left: cover.x * scale, top: cover.y * scale, width: cover.w * scale, height: cover.h * scale, background: cover.color }} />
                  ))}
                  {elements.filter(e => e.page === page.id).map(element => (
                    <Box key={element.id} rect={element} scale={scale} turn={page.turn} label={element.type === 'text' ? `Text: ${element.text}` : NAMES[element.type]}
                      selected={element.id === selectedId} onSelect={() => setSelectedId(element.id)} onRemove={() => remove(element.id)}
                      resizable={element.type !== 'text'} keepRatio={['picture', 'drawing'].includes(element.type)}
                      onChange={({ x, y, w, h }) => update(element.id, { x, y, w, h })}>
                      {shown => <ElementView element={{ ...element, w: shown.w, h: shown.h }} scale={scale} />}
                    </Box>
                  ))}
                  {mode === 'retype' && found?.page === page.id && found.lines.map((line, i) => (
                    <button key={i} onClick={() => retype(line)} aria-label={`Change: ${line.text}`} className="absolute z-20 border border-[#1d6fe0] bg-[#1d6fe0]/15 hover:bg-[#1d6fe0]/35"
                      style={{ left: line.x * scale, top: line.y * scale, width: line.w * scale, height: line.size * LINE_HEIGHT * scale }} />
                  ))}
                  {mode === 'draw' && <DrawLayer page={page} scale={scale} color={pen} thick={2} onDone={element => { add(element); setSelectedId(null); }} />}
                </div>
              </Turned>
            </div>
          )}
        </div>

        <div className="space-y-5">
          {selected && <Settings key={selected.id} element={selected} onChange={(fields, tag) => update(selected.id, fields, tag)} onRemove={() => remove(selected.id)} />}
          <Panel title={`Page ${at + 1} of ${pages.length}`}>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => movePage(-1)} disabled={at === 0} className="btn btn-secondary">Move up</button>
              <button onClick={() => movePage(1)} disabled={at === pages.length - 1} className="btn btn-secondary">Move down</button>
              <button onClick={turnPage} className="btn btn-secondary">Rotate</button>
              <button onClick={deletePage} disabled={pages.length === 1} className="btn btn-secondary">Delete</button>
              <button onClick={addPage} className="btn btn-secondary">Add empty page</button>
              <FileButton accept="application/pdf" multiple onFiles={picked => open(picked, true)} disabled={Boolean(busy)}>Add another PDF</FileButton>
            </div>
          </Panel>
          <p className="text-sm text-(--muted)">
            Nothing is uploaded or saved until you download. Form fields, bookmarks and digital signatures may not work in the new file.
          </p>
          <FileButton accept="application/pdf" multiple className="btn-text" disabled={Boolean(busy)}
            onFiles={picked => (!canUndo || confirm('Open another file? Your changes will be lost.')) && open(picked, false)}>Open a different PDF</FileButton>
        </div>
      </div>
    </div>
  );
}
