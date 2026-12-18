'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { CLIP_SIZES, renderClip } from '../../creator/clipVideo';
import { clipCaptions, findMoments, formatTime, parseTime, parseTranscript, toSrt, youtubeId } from '../../creator/transcript';
import { findClips } from '../../services/creatorAi';
import { AiNote, Field, Panel, copyText, download, fileName, useAi, useSaved } from './shared';

const LENGTHS = [
  { id: '15-30', label: '15 to 30 seconds' },
  { id: '20-60', label: '20 to 60 seconds' },
  { id: '45-90', label: '45 to 90 seconds' },
];
const FOCUS = [{ id: '0', label: 'Left' }, { id: '0.5', label: 'Center' }, { id: '1', label: 'Right' }];

const withId = clip => ({ ...clip, id: crypto.randomUUID() });

function TimeField({ label, seconds, onChange }) {
  const [text, setText] = useState(formatTime(seconds));
  return (
    <Field label={label} value={text} aria-invalid={Number.isNaN(parseTime(text))} placeholder="1:30"
      onChange={next => { setText(next); if (!Number.isNaN(parseTime(next))) onChange(parseTime(next)); }} />
  );
}

function ClipCard({ clip, cues, hasVideo, youtube, rendering, onPreview, onRender, onCancel, onChange, onRemove }) {
  const length = clip.end - clip.start;
  const captions = clipCaptions(cues, clip.start, clip.end);

  return (
    <li className="panel p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
        <p className="font-bold">
          {formatTime(clip.start)} to {formatTime(clip.end)}
          <span className="text-(--muted)"> ({length > 0 ? `${Math.round(length)} seconds` : 'end must be after start'})</span>
        </p>
        <button onClick={onRemove} className="text-sm font-bold text-(--danger) hover:underline">Remove</button>
      </div>
      {clip.reason && <p className="mb-3 text-sm text-(--muted)">Why: {clip.reason}</p>}
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Title" value={clip.title} onChange={title => onChange({ title })} />
        <Field label="Hook text (first 3 seconds)" value={clip.hook} onChange={hook => onChange({ hook })} />
        <TimeField label="Start" seconds={clip.start} onChange={start => onChange({ start })} />
        <TimeField label="End" seconds={clip.end} onChange={end => onChange({ end })} />
      </div>
      <div className="flex flex-wrap items-center gap-2 mt-4">
        {rendering?.id === clip.id ? (
          <>
            <progress value={rendering.progress} max={1} aria-label="Making the video" className="h-4 w-40 accent-(--action)" />
            <button onClick={onCancel} className="btn btn-secondary">Cancel</button>
          </>
        ) : (
          <button onClick={onRender} disabled={!hasVideo || Boolean(rendering) || length <= 0} className="btn btn-primary">Make video</button>
        )}
        <button onClick={onPreview} disabled={!hasVideo || length <= 0} className="btn btn-secondary">Preview</button>
        <button onClick={() => download(toSrt(captions), `${fileName(clip.title)}.srt`)} disabled={!captions.length} className="btn btn-secondary">Subtitles</button>
        <button onClick={() => copyText(`${clip.title}\n\n${clip.hook}`)} className="btn btn-text">Copy text</button>
        {youtube && (
          <a href={`https://www.youtube.com/watch?v=${youtube}&t=${Math.floor(clip.start)}s`} target="_blank" rel="noopener noreferrer"
            className="text-sm font-bold text-(--primary) underline">Watch on YouTube</a>
        )}
      </div>
    </li>
  );
}

export default function ClipMaker() {
  const [transcript, setTranscript] = useSaved('creator-transcript', '');
  const [clips, setClips] = useSaved('creator-clips', []);
  const [link, setLink] = useSaved('creator-clip-link', '');
  const [length, setLength] = useState('20-60');
  const [ratio, setRatio] = useState('9:16');
  const [focus, setFocus] = useState('0.5');
  const [subtitles, setSubtitles] = useState(true);
  const [videoUrl, setVideoUrl] = useState(null);
  const [rendering, setRendering] = useState(null);
  const player = useRef(null);
  const stopAt = useRef(null);
  const cancel = useRef(null);
  const { busy, run } = useAi();

  const cues = useMemo(() => parseTranscript(transcript), [transcript]);
  const youtube = youtubeId(link);
  const [min, max] = length.split('-').map(Number);

  useEffect(() => () => { if (videoUrl) URL.revokeObjectURL(videoUrl); }, [videoUrl]);
  useEffect(() => () => cancel.current?.abort(), []);

  const replaceClips = found => {
    if (!found.length) return toast.error(`No moment of ${min} to ${max} seconds found. Try another length or a longer transcript.`);
    if (clips.length && !confirm('Replace the clips you have now?')) return;
    setClips(found.map(withId));
  };

  const preview = clip => {
    const video = player.current;
    stopAt.current = clip.end;
    video.currentTime = clip.start;
    video.play();
    video.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };

  const makeVideo = async clip => {
    player.current?.pause();
    cancel.current = new AbortController();
    setRendering({ id: clip.id, progress: 0 });
    try {
      const result = await renderClip(videoUrl, {
        ...clip, ratio, focus: Number(focus),
        captions: subtitles ? clipCaptions(cues, clip.start, clip.end) : [],
        signal: cancel.current.signal,
        onProgress: progress => setRendering({ id: clip.id, progress }),
      });
      if (result) {
        download(result.blob, `${fileName(clip.title)}.${result.extension}`);
        toast.success('Clip downloaded');
      }
    } catch (e) {
      toast.error(e.message);
    } finally {
      setRendering(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid lg:grid-cols-2 gap-6 items-start">
        <Panel title="1. Add your video">
          <label className="label" htmlFor="clip-file">Video or podcast file</label>
          <input id="clip-file" type="file" accept="video/*,audio/*" className="field" disabled={Boolean(rendering)}
            onChange={e => setVideoUrl(e.target.files[0] ? URL.createObjectURL(e.target.files[0]) : null)} />
          <p className="mt-1 text-[13px] text-(--muted)">The file stays on your device.</p>
          {videoUrl && (
            <video ref={player} src={videoUrl} controls playsInline className="mt-4 w-full max-h-80 border border-(--border) bg-black"
              onError={() => toast.error('This browser cannot play that file. Try an MP4 or WebM file.')}
              onPause={() => { stopAt.current = null; }}
              onTimeUpdate={e => { if (stopAt.current !== null && e.target.currentTime >= stopAt.current) e.target.pause(); }} />
          )}
          <Field className="mt-4" label="YouTube link (optional)" type="url" value={link} onChange={setLink}
            placeholder="https://www.youtube.com/watch?v=…" aria-invalid={Boolean(link) && !youtube}
            hint="Adds a link to each moment. This site cannot download from YouTube, so to make clips, add the original file above." />
        </Panel>

        <Panel title="2. Add the transcript">
          <Field label="Transcript with times" rows={9} value={transcript} onChange={setTranscript}
            placeholder={'0:00 Nobody tells you this about starting a channel.\n0:06 I lost three months because of one mistake.'}
            hint="On YouTube, open the description, choose “Show transcript”, then copy it here. SRT and VTT text works too." />
          <div className="mt-4">
            <label className="label" htmlFor="clip-srt">Or open a subtitle file</label>
            <input id="clip-srt" type="file" accept=".srt,.vtt,.txt" className="field"
              onChange={async e => { const file = e.target.files[0]; if (file) setTranscript(await file.text()); }} />
          </div>
          {transcript.trim() && (
            <p role="status" className="mt-3 text-sm font-bold">
              {cues.length ? `${cues.length} lines read, up to ${formatTime(cues.at(-1).end)}.` : 'No times found. Each line needs a time, like 1:30.'}
            </p>
          )}
        </Panel>
      </div>

      <Panel title="3. Find the best moments">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Field label="Clip length" value={length} onChange={setLength} options={LENGTHS} />
          <Field label="Shape" value={ratio} onChange={setRatio} options={Object.keys(CLIP_SIZES)} />
          <Field label="Keep this side in view" value={focus} onChange={setFocus} options={FOCUS} />
          <label className="flex items-center gap-2 self-end min-h-10 font-bold">
            <input type="checkbox" checked={subtitles} onChange={e => setSubtitles(e.target.checked)} className="size-5 accent-(--action)" />
            Add subtitles
          </label>
        </div>
        <div className="flex flex-wrap gap-3 mt-5">
          <button onClick={() => replaceClips(findMoments(cues, { min, max }))} disabled={!cues.length} className="btn btn-primary">Find moments</button>
          <button disabled={!cues.length || Boolean(busy)} className="btn btn-secondary"
            onClick={() => run('find', async () => replaceClips(await findClips(cues, { min, max, count: 6 })))}>
            {busy ? 'Reading…' : 'Find with AI'}
          </button>
          <button onClick={() => setClips([...clips, withId({ start: 0, end: max, title: 'My clip', hook: '', reason: '' })])} className="btn btn-secondary">Add a clip by time</button>
        </div>
        <div className="mt-4"><AiNote what="the transcript" /></div>
      </Panel>

      {clips.length > 0 && (
        <section aria-labelledby="clips-title">
          <h2 id="clips-title" className="display text-3xl">Your clips</h2>
          <p className="mt-1 mb-4 font-bold">
            {videoUrl ? 'Making a video takes as long as the clip lasts. Keep this tab open while it runs.' : 'Add your video file above to preview clips and make videos.'}
          </p>
          <ul className="grid lg:grid-cols-2 gap-5">
            {clips.map(clip => (
              <ClipCard key={clip.id} clip={clip} cues={cues} hasVideo={Boolean(videoUrl)} youtube={youtube} rendering={rendering}
                onPreview={() => preview(clip)} onRender={() => makeVideo(clip)} onCancel={() => cancel.current.abort()}
                onChange={fields => setClips(clips.map(c => (c.id === clip.id ? { ...c, ...fields } : c)))}
                onRemove={() => setClips(clips.filter(c => c.id !== clip.id))} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
