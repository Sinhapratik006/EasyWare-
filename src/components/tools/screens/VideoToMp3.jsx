'use client';

import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { openMedia, toMp3 } from '../../../creator/extractAudio';
import { formatTime, parseTime } from '../../../creator/transcript';
import { Field, Panel, download, fileName } from '../../creator/shared';
import FileButton from '../FileButton';

const QUALITIES = [
  { id: '320', label: 'Best (320 kbps)' }, { id: '192', label: 'High (192 kbps)' }, { id: '128', label: 'Normal (128 kbps)' }, { id: '64', label: 'Small file, for speech (64 kbps)' },
];

const size = bytes => (bytes < 1e6 ? `${Math.max(1, Math.round(bytes / 1e3))} KB` : `${(bytes / 1e6).toFixed(1)} MB`);

export default function VideoToMp3() {
  const [media, setMedia] = useState(null);
  const [kbps, setKbps] = useState('192');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [opening, setOpening] = useState(false);
  const [progress, setProgress] = useState(null); // 0 to 1 while working
  const [result, setResult] = useState(null); // { blob, url }
  const job = useRef(null);

  useEffect(() => () => job.current?.abort(), []);
  useEffect(() => () => media?.input.dispose(), [media]);
  useEffect(() => () => result && URL.revokeObjectURL(result.url), [result]);

  const start = from.trim() ? parseTime(from) : 0;
  const end = to.trim() ? parseTime(to) : media?.duration;
  const problem = !media ? '' : Number.isNaN(start) || Number.isNaN(end) ? 'Write times like 1:30.'
    : start >= media.duration ? `The video is only ${formatTime(media.duration)} long.` : end <= start ? 'The end must be after the start.' : '';
  const length = media && !problem ? Math.min(end, media.duration) - start : 0;
  const working = progress !== null;

  // An MP3 made with other settings is out of date.
  const change = set => value => {
    set(value);
    setResult(null);
  };

  const open = async ([file]) => {
    setOpening(true);
    setMedia(null);
    setResult(null);
    setFrom('');
    setTo('');
    try {
      setMedia(await openMedia(file));
    } catch (error) {
      toast.error(error.message);
    } finally {
      setOpening(false);
    }
  };

  const convert = async () => {
    job.current = new AbortController();
    setResult(null);
    setProgress(0);
    try {
      const blob = await toMp3(media, {
        kbps: Number(kbps), start, end: Math.min(end, media.duration), signal: job.current.signal,
        onProgress: value => setProgress(Math.floor(value * 100) / 100),
      });
      if (blob) setResult({ blob, url: URL.createObjectURL(blob) });
    } catch (error) {
      console.error(error);
      toast.error('The MP3 could not be made. The video may be damaged.');
    } finally {
      setProgress(null);
    }
  };

  return (
    <div className="space-y-6">
      <Panel>
        <FileButton accept="video/*,audio/*,.mkv,.mov" onFiles={open} disabled={opening || working} className={media ? 'btn-secondary' : 'btn-primary'}>
          {opening ? 'Opening…' : media ? 'Choose another video' : 'Choose video'}
        </FileButton>
        <p className="mt-3 text-sm text-(--muted)">
          Your video stays in this browser and is not uploaded. Works with MP4, MOV, WebM and MKV. Only use sound you made or have permission to use.
        </p>
      </Panel>

      {media && (
        <Panel title="Make an MP3">
          <p className="mb-4 font-bold wrap-anywhere">{media.name} <span className="text-(--muted)">({formatTime(media.duration)})</span></p>
          <div className="grid sm:grid-cols-3 gap-4">
            <Field label="Quality" value={kbps} onChange={change(setKbps)} options={QUALITIES} disabled={working} />
            <Field label="Start (optional)" value={from} onChange={change(setFrom)} placeholder="0:00" disabled={working} />
            <Field label="End (optional)" value={to} onChange={change(setTo)} placeholder={formatTime(media.duration)} disabled={working} />
          </div>
          <p className={`mt-2 text-sm ${problem ? 'font-bold text-(--danger)' : 'text-(--muted)'}`}>{problem || `About ${size((length * Number(kbps) * 1000) / 8)}`}</p>
          <div className="flex flex-wrap items-center gap-3 mt-4">
            <button onClick={convert} disabled={working || Boolean(problem)} className="btn btn-primary">{working ? `Working… ${Math.round(progress * 100)}%` : 'Make MP3'}</button>
            {working && <button onClick={() => job.current.abort()} className="btn btn-secondary">Stop</button>}
            {working && <progress value={progress} aria-label="Progress" className="flex-1 min-w-40" />}
          </div>
          {result && (
            <div className="mt-5 pt-5 border-t border-(--border)">
              <audio controls src={result.url} aria-label="Your MP3" className="w-full mb-4" />
              <button onClick={() => download(result.blob, `${fileName(media.name.replace(/\.\w+$/, ''))}.mp3`)} className="btn btn-primary">Download MP3 ({size(result.blob.size)})</button>
            </div>
          )}
        </Panel>
      )}
    </div>
  );
}
