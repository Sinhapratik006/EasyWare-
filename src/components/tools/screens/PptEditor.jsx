'use client';

import { memo, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { emptyParts } from '../../../editors/newPptx';
import { readPicture } from '../../../editors/picture';
import { addPicture, closeDeck, copySlide, newSlide, openPptx, readDeck, savePptx } from '../../../editors/pptx';
import { addPictureShape, addTextBox, lastShapeId, removeShape, setCell, setRect, setStyle, setText, viewSlide } from '../../../editors/slides';
import { Field, Panel, download } from '../../creator/shared';
import { Box, ColorInput, FileButton, useHistory, useWidth } from './editor';
import SlideView, { ShapeView } from './SlideView';

const PPTX = '.pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation';
const ALIGN = [{ id: 'l', label: 'Left' }, { id: 'ctr', label: 'Center' }, { id: 'r', label: 'Right' }, { id: 'just', label: 'Justify' }];
const ALIGN_IDS = { left: 'l', center: 'ctr', right: 'r', justify: 'just' };
const EMPTY_VIEW = { background: '#ffffff', behind: [], shapes: [], broken: true };

function safeView(deck, slide) {
  try {
    return viewSlide(deck, slide);
  } catch (error) {
    console.error(error);
    return EMPTY_VIEW;
  }
}

const Thumbnail = memo(function Thumbnail({ deck, slide }) {
  const view = useMemo(() => safeView(deck, slide), [deck, slide]);
  return <SlideView view={view} w={deck.w} h={deck.h} scale={128 / deck.w} />;
});

function Settings({ shape, onEdit, onRemove }) {
  const first = shape.paragraphs?.[0];
  const style = (change, name) => onEdit(xml => setStyle(xml, shape.id, change), name);
  const color = /^#[0-9a-f]{6}$/i.test(first?.base.color ?? '') ? first.base.color : '#000000';

  return (
    <Panel title={shape.label} actions={!shape.nested && <button onClick={onRemove} className="btn btn-text text-(--danger)">Delete</button>}>
      {shape.kind === 'text' && (
        <div className="space-y-4">
          <Field label="Text" rows={5} value={shape.text} onChange={text => onEdit(xml => setText(xml, shape.id, text), 'text')} />
          {first && (
            <div className="grid grid-cols-2 gap-4">
              <Field label="Size" type="number" min={1} max={400} step="any" value={first.base.size} onChange={value => Number(value) >= 1 && Number(value) <= 400 && style({ size: Number(value) }, 'size')} />
              <ColorInput label="Color" value={color} onChange={value => style({ color: value }, 'color')} />
              <Field label="Align" value={ALIGN_IDS[first.align]} onChange={align => style({ align })} options={ALIGN} />
              <div className="self-end font-bold">
                <label className="flex items-center gap-2"><input type="checkbox" checked={first.base.bold} onChange={e => style({ bold: e.target.checked })} /> Bold</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={first.base.italic} onChange={e => style({ italic: e.target.checked })} /> Italic</label>
              </div>
            </div>
          )}
          <p className="text-sm text-(--muted)">Size, color and style apply to all text in this box.</p>
        </div>
      )}
      {shape.kind === 'table' && (
        <div className="space-y-3 max-h-96 overflow-auto">
          {shape.rows.flatMap((row, i) => row.cells.map((cell, j) => !cell.hidden && (
            <Field key={`${i}-${j}`} label={`Row ${i + 1}, column ${j + 1}`} rows={1} value={cell.text} onChange={text => onEdit(xml => setCell(xml, shape.id, i, j, text), `${i}-${j}`)} />
          )))}
        </div>
      )}
      {shape.kind === 'other' && <p>This is not shown here and its contents cannot be changed. It stays in your file.</p>}
      <p className="mt-3 text-sm text-(--muted)">
        {shape.nested ? 'This is part of a group. Choose an empty part of the group to move all of it.' : shape.fixed ? 'This cannot be moved here.' : 'Drag to move, or use the arrow keys.'}
      </p>
    </Panel>
  );
}

export default function PptEditor() {
  const { now: slides, change, undo, redo, canUndo, canRedo, reset } = useHistory([]);
  const [deck, setDeck] = useState(null);
  const [slideId, setSlideId] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [layout, setLayout] = useState('');
  const [busy, setBusy] = useState('');
  const [stage, stageWidth] = useWidth();

  const at = Math.max(0, slides.findIndex(slide => slide.id === slideId));
  const slide = slides[at];
  const view = useMemo(() => (slide ? safeView(deck, slide) : EMPTY_VIEW), [deck, slide]);
  const selected = view.shapes.find(shape => shape.id === selectedId);
  const scale = deck ? stageWidth / deck.w : 0;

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

  const show = id => {
    setSlideId(id);
    setSelectedId(null);
  };
  const load = ({ deck: next, slides: list }) => {
    if (deck) closeDeck(deck);
    setDeck(next);
    setLayout((next.layouts[1] ?? next.layouts[0])?.path ?? '');
    reset(list);
    show(list[0]?.id);
  };
  const open = ([file]) => work('Opening…', async () => load(await openPptx(file)));
  const create = () => {
    const { deck: next } = readDeck(emptyParts(), 'presentation.pptx');
    load({ deck: next, slides: [newSlide(next, next.layouts[0].path)] });
  };

  // Changes the current slide's XML. Edits to the same box in a row are undone together.
  const edit = (update, name) => change(list => list.map(s => (s.id === slide.id ? { ...s, xml: update(s.xml) } : s)), name && `${slide.id}-${selectedId}-${name}`);
  const addText = () => {
    const xml = addTextBox(slide.xml, { x: deck.w * 0.1, y: deck.h * 0.4, w: deck.w * 0.5, h: 40 }, 'New text');
    edit(() => xml);
    setSelectedId(lastShapeId(xml));
  };
  const addImage = ([file]) => work('Adding…', async () => {
    const picture = await readPicture(file);
    const fit = Math.min((deck.w * 0.5) / picture.w, (deck.h * 0.6) / picture.h);
    const [w, h] = [picture.w * fit, picture.h * fit];
    const { rels, id } = addPicture(deck, slide, picture);
    const xml = addPictureShape(slide.xml, { x: (deck.w - w) / 2, y: (deck.h - h) / 2, w, h }, id, file.name);
    change(list => list.map(s => (s.id === slide.id ? { ...s, xml, rels } : s)));
    setSelectedId(lastShapeId(xml));
  });
  const remove = id => {
    setSelectedId(null); // The other shapes get new ids.
    edit(xml => removeShape(xml, id));
  };

  const insert = added => {
    change(list => [...list.slice(0, at + 1), added, ...list.slice(at + 1)]);
    show(added.id);
  };
  const moveSlide = by => change(list => {
    const next = [...list];
    const [moved] = next.splice(at, 1);
    next.splice(at + by, 0, moved);
    return next;
  });
  const deleteSlide = () => {
    show((slides[at + 1] ?? slides[at - 1]).id);
    change(list => list.filter(s => s.id !== slide.id));
  };
  const save = () => work('Saving…', async () => download(await savePptx(deck, slides), `${deck.name.replace(/\.pptx$/i, '')}-edited.pptx`));

  if (!deck) {
    return (
      <Panel>
        <div className="flex flex-wrap gap-3">
          <FileButton accept={PPTX} onFiles={open} disabled={Boolean(busy)} className="btn-primary">{busy || 'Open PowerPoint file'}</FileButton>
          <button onClick={create} disabled={Boolean(busy)} className="btn btn-secondary">New presentation</button>
        </div>
        <p className="mt-3 text-sm text-(--muted)">Works with .pptx files, also from Google Slides. Your file stays in this browser and is not uploaded.</p>
      </Panel>
    );
  }

  const renderShape = shape => (
    <Box rect={shape.rect} scale={scale} rotate={shape.turn} selected={shape.id === selectedId} movable={!shape.nested && !shape.fixed}
      label={shape.text ? `${shape.label}: ${shape.text}` : shape.label} keepRatio={shape.kind === 'picture'} resizable={shape.kind !== 'table'}
      onSelect={() => setSelectedId(shape.id)} onRemove={shape.nested ? undefined : () => remove(shape.id)} onChange={rect => edit(xml => setRect(xml, shape.id, rect))}>
      {rect => <ShapeView shape={shape} rect={rect} scale={scale} prompts />}
    </Box>
  );

  return (
    <div className="space-y-5">
      <Panel>
        <div className="flex flex-wrap gap-2">
          <button onClick={addText} disabled={!slide} className="btn btn-secondary">Add text</button>
          <FileButton accept="image/png,image/jpeg,image/webp" onFiles={addImage} disabled={!slide || Boolean(busy)}>Add picture</FileButton>
          <button onClick={undo} disabled={!canUndo} className="btn btn-text">Undo</button>
          <button onClick={redo} disabled={!canRedo} className="btn btn-text">Redo</button>
          <button onClick={save} disabled={!slides.length || Boolean(busy)} className="btn btn-primary sm:ml-auto">{busy || 'Download PowerPoint'}</button>
        </div>
      </Panel>

      <div className="grid grid-cols-1 lg:grid-cols-[170px_minmax(0,1fr)_280px] gap-5 items-start">
        <nav aria-label="Slides" className="flex lg:flex-col gap-3 p-2 overflow-auto lg:max-h-[80vh]">
          {slides.map((s, i) => (
            <button key={s.id} onClick={() => show(s.id)} aria-current={s.id === slide.id ? 'page' : undefined} aria-label={`Slide ${i + 1}`}
              className={`shrink-0 p-1.5 border-2 bg-(--surface) text-sm font-bold ${s.id === slide.id ? 'border-(--primary)' : 'border-(--border)'}`}>
              <Thumbnail deck={deck} slide={s} />{i + 1}
            </button>
          ))}
        </nav>

        <div ref={stage} className="min-w-0">
          {slide && scale > 0 && (
            <div onPointerDown={() => setSelectedId(null)} className="outline outline-(--ink)">
              <SlideView view={view} w={deck.w} h={deck.h} scale={scale} renderShape={renderShape} />
            </div>
          )}
          {slide && view.broken && <p role="alert" className="mt-3 font-bold text-(--danger)">This slide could not be shown. It stays in your file as it was.</p>}
          {!slide && <p className="font-bold">There are no slides yet. Add one to start.</p>}
          <p className="mt-3 text-sm text-(--muted)">This preview is close to PowerPoint, not exact. Fonts, effects, charts and animations can look different or be missing here, but stay in the file.</p>
        </div>

        <div className="space-y-5">
          {selected && <Settings key={`${slide.id}-${selected.id}`} shape={selected} onEdit={edit} onRemove={() => remove(selected.id)} />}
          <Panel title={slides.length ? `Slide ${at + 1} of ${slides.length}` : 'Slides'}>
            {slide && (
              <div className="flex flex-wrap gap-2 mb-4">
                <button onClick={() => moveSlide(-1)} disabled={at === 0} className="btn btn-secondary">Move up</button>
                <button onClick={() => moveSlide(1)} disabled={at === slides.length - 1} className="btn btn-secondary">Move down</button>
                <button onClick={() => insert(copySlide(slide))} className="btn btn-secondary">Copy</button>
                <button onClick={deleteSlide} disabled={slides.length === 1} className="btn btn-secondary">Delete</button>
              </div>
            )}
            {deck.layouts.length > 0 && (
              <>
                <Field label="Layout for a new slide" value={layout} onChange={setLayout} options={deck.layouts.map(({ path, name }) => ({ id: path, label: name }))} />
                <button onClick={() => insert(newSlide(deck, layout))} className="btn btn-secondary mt-3">Add slide</button>
              </>
            )}
          </Panel>
          <p className="text-sm text-(--muted)">Nothing is uploaded or saved until you download.</p>
          <FileButton accept={PPTX} className="btn-text" disabled={Boolean(busy)} onFiles={files => (!canUndo || confirm('Open another file? Your changes will be lost.')) && open(files)}>Open a different file</FileButton>
        </div>
      </div>
    </div>
  );
}
