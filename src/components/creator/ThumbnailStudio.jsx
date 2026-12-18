'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { DEFAULT_BRAND, FONTS, LAYOUTS, SIZES, drawDesign, loadFonts } from '../../creator/studio';
import { headlineIdeas } from '../../services/creatorAi';
import { AiNote, Field, Panel, download, fileName, useAi, useSaved } from './shared';

// Three color orders from the same brand colors.
const COLOR_MIXES = [
  brand => brand,
  brand => ({ ...brand, background: brand.accent, accent: brand.background }),
  brand => ({ ...brand, background: brand.text, text: brand.accent }),
];

function Canvas({ design, width, fontsReady, label }) {
  const ref = useRef(null);
  const scale = width / design.w;

  useEffect(() => {
    const ctx = ref.current.getContext('2d');
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawDesign(ctx, design);
  }, [design, scale, fontsReady]);

  return <canvas ref={ref} width={width} height={Math.round(design.h * scale)} role="img" aria-label={label} className="block max-w-full max-h-[70vh] mx-auto" />;
}

async function saveImage(design, name) {
  await loadFonts(FONTS);
  const canvas = Object.assign(document.createElement('canvas'), { width: design.w, height: design.h });
  drawDesign(canvas.getContext('2d'), design);
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  if (blob) download(blob, `${fileName(name)}.png`);
  else toast.error('The image could not be made');
}

function ColorField({ label, value, onChange }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <input type="color" value={value} onChange={e => onChange(e.target.value)}
        className="block h-10 w-full p-1 border border-(--border-strong) rounded-md bg-(--surface) cursor-pointer" />
    </label>
  );
}

export default function ThumbnailStudio() {
  const [brand, setBrand] = useSaved('creator-brand', DEFAULT_BRAND);
  const [mode, setMode] = useState(() => (new URLSearchParams(window.location.search).get('type') === 'meme' ? 'meme' : 'design'));
  const [sizeId, setSizeId] = useState('youtube');
  const [layout, setLayout] = useState('burst');
  const [mix, setMix] = useState(0);
  const [headline, setHeadline] = useState('I tried it for 30 days!');
  const [subtext, setSubtext] = useState('Here is what happened');
  const [top, setTop] = useState('When the video is done');
  const [bottom, setBottom] = useState('But you forgot to hit record');
  const [image, setImage] = useState(null);
  const [fontsReady, setFontsReady] = useState(false);
  const [ideas, setIdeas] = useState([]);
  const { busy, run } = useAi();

  useEffect(() => {
    let current = true;
    loadFonts(FONTS).catch(() => {}).then(() => { if (current) setFontsReady(true); });
    return () => { current = false; };
  }, []);

  const size = SIZES.find(s => s.id === sizeId);
  const design = useMemo(
    () => ({ w: size.w, h: size.h, mode, layout, headline, subtext, top, bottom, image, brand: COLOR_MIXES[mix](brand) }),
    [size, mode, layout, headline, subtext, top, bottom, image, brand, mix],
  );
  const variations = useMemo(
    () => (mode === 'meme' ? [] : LAYOUTS.flatMap(({ id, label }) => COLOR_MIXES.map((colors, i) => (
      { layout: id, mix: i, label: `${label}, colors ${i + 1}`, design: { ...design, layout: id, brand: colors(brand) } }
    )))),
    [design, mode, brand],
  );

  const openImage = async file => {
    if (!file) return setImage(null);
    const url = URL.createObjectURL(file);
    const picture = new Image();
    picture.src = url;
    try {
      await picture.decode();
      setImage(picture);
    } catch {
      toast.error('That image could not be opened');
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  const name = mode === 'meme' ? top : headline;
  const updateBrand = fields => setBrand({ ...brand, ...fields });
  const saveAll = async () => {
    for (const variation of variations) await saveImage(variation.design, `${name} ${variation.label}`);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-[340px_minmax(0,1fr)] gap-6 items-start">
        <Panel title="Your design">
          <div className="space-y-4">
            <Field label="Type" value={mode} onChange={setMode} options={[{ id: 'design', label: 'Thumbnail or graphic' }, { id: 'meme', label: 'Meme card' }]} />
            <Field label="Size" value={sizeId} onChange={setSizeId} options={SIZES.map(s => ({ id: s.id, label: `${s.label} (${s.w} × ${s.h})` }))} />
            {mode === 'meme' ? (
              <>
                <Field label="Top text" rows={2} value={top} onChange={setTop} />
                <Field label="Bottom text" rows={2} value={bottom} onChange={setBottom} />
              </>
            ) : (
              <>
                <Field label="Headline" rows={2} value={headline} onChange={setHeadline} />
                <Field label="Small text" value={subtext} onChange={setSubtext} />
              </>
            )}
            <div>
              <label className="label" htmlFor="studio-image">Your picture</label>
              <input id="studio-image" type="file" accept="image/*" className="field" onChange={e => openImage(e.target.files[0])} />
              <p className="mt-1 text-[13px] text-(--muted)">The picture stays on your device.</p>
            </div>
          </div>
        </Panel>

        <div className="min-w-0 space-y-6">
          <div className="panel p-3"><Canvas design={design} width={size.w} fontsReady={fontsReady} label="Your design" /></div>
          <button onClick={() => saveImage(design, name)} className="btn btn-primary">Download PNG</button>
          {mode === 'design' && (
            <Panel title="Headline ideas">
              <button onClick={() => run('headlines', async () => setIdeas(await headlineIdeas(`${headline} ${subtext}`)))}
                disabled={!headline.trim() || Boolean(busy)} className="btn btn-secondary">{busy ? 'Thinking…' : 'Suggest with AI'}</button>
              {ideas.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-4">
                  {ideas.map(idea => <button key={idea} onClick={() => setHeadline(idea)} className="btn btn-secondary">{idea}</button>)}
                </div>
              )}
              <div className="mt-3"><AiNote what="the headline and small text" /></div>
            </Panel>
          )}
        </div>
      </div>

      {mode === 'design' && (
        <>
          <Panel title="Brand style">
            <div className="grid grid-cols-3 lg:grid-cols-5 gap-4">
              <Field className="col-span-3 sm:col-span-1" label="Name on image" value={brand.name} onChange={value => updateBrand({ name: value })} placeholder="@yourname" />
              <Field className="col-span-3 sm:col-span-2 lg:col-span-1" label="Font" value={brand.font} onChange={font => updateBrand({ font })} options={FONTS} />
              <ColorField label="Background" value={brand.background} onChange={background => updateBrand({ background })} />
              <ColorField label="Accent" value={brand.accent} onChange={accent => updateBrand({ accent })} />
              <ColorField label="Text" value={brand.text} onChange={text => updateBrand({ text })} />
            </div>
            <p className="mt-3 text-sm text-(--muted)">Saved in this browser and used for every design.</p>
          </Panel>

          <Panel title="Variations" actions={<button onClick={saveAll} className="btn btn-secondary">Download all {variations.length}</button>}>
            <ul className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {variations.map(v => {
                const selected = v.layout === layout && v.mix === mix;
                return (
                  <li key={v.label}>
                    <button onClick={() => { setLayout(v.layout); setMix(v.mix); }} aria-pressed={selected}
                      className={`block w-full p-1 border-4 ${selected ? 'border-(--action)' : 'border-transparent hover:border-(--primary)'}`}>
                      <Canvas design={v.design} width={400} fontsReady={fontsReady} label={v.label} />
                    </button>
                  </li>
                );
              })}
            </ul>
          </Panel>
        </>
      )}
    </div>
  );
}
