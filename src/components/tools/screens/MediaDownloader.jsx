'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';
import { Field, Panel, download, fileName } from '../../creator/shared';

const photoUrl = src => `/api/media/photo?${new URLSearchParams({ src })}`;
const EXTENSIONS = { 'image/jpeg': 'jpg', 'video/quicktime': 'mov', 'video/x-matroska': 'mkv' };

async function request(url) {
  const response = await fetch(url);
  if (response.ok) return response;
  const { error } = await response.json().catch(() => ({}));
  throw new Error(error || `The server answered with status ${response.status}`);
}

async function saveFile(url, name) {
  const blob = await (await request(url)).blob();
  const type = blob.type.split(';')[0];
  download(blob, `${name}.${EXTENSIONS[type] ?? type.split('/')[1]}`);
}

function Item({ media, number, name, url }) {
  const [size, setSize] = useState('');
  const [saving, setSaving] = useState('');
  const video = media.type === 'video';
  const label = `${video ? 'Video' : 'Photo'} ${number}`;

  const save = async (kind, address, suffix) => {
    setSaving(kind);
    try {
      await saveFile(address, `${name}-${suffix}`);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving('');
    }
  };

  return (
    <li className="flex flex-col gap-3 p-3 border border-(--border) bg-(--surface-alt)">
      {media.cover && (
        <img src={photoUrl(media.cover)} alt={`Preview of ${label.toLowerCase()}`} loading="lazy" className="w-full h-64 object-contain bg-(--surface)" />
      )}
      <h3 className="font-bold">{label}</h3>
      {video && media.sizes.length > 0 && (
        <Field label="Quality" value={size} onChange={setSize}
          options={[{ id: '', label: `Best (${media.sizes[0]}p)` }, ...media.sizes.slice(1).map(s => ({ id: String(s), label: `${s}p` }))]} />
      )}
      {media.silent && <p className="text-sm font-bold text-(--danger)">This video may save without sound, because the server has no ffmpeg.</p>}
      <div className="flex flex-wrap gap-2 mt-auto">
        {video && (
          <button onClick={() => save('video', `/api/media/video?${new URLSearchParams({ url, item: media.item, size })}`, number)}
            disabled={Boolean(saving)} className="btn btn-primary">{saving === 'video' ? 'Downloading…' : 'Download video'}</button>
        )}
        {media.cover && (
          <button onClick={() => save('photo', photoUrl(media.cover), video ? `${number}-cover` : number)}
            disabled={Boolean(saving)} className={`btn ${video ? 'btn-secondary' : 'btn-primary'}`}>
            {saving === 'photo' ? 'Downloading…' : video ? 'Download cover' : 'Download photo'}
          </button>
        )}
      </div>
      {saving === 'video' && <p role="status" className="text-sm">Long videos can take a few minutes. Keep this page open.</p>}
    </li>
  );
}

export default function MediaDownloader() {
  const [link, setLink] = useState('');
  const [post, setPost] = useState(null);
  const [loading, setLoading] = useState(false);

  const find = async e => {
    e.preventDefault();
    setLoading(true);
    setPost(null);
    try {
      setPost(await (await request(`/api/media?${new URLSearchParams({ url: link })}`)).json());
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <Panel>
        <form onSubmit={find} className="flex flex-wrap items-end gap-3">
          <Field className="flex-1 min-w-56" label="Link to a post, video, reel or pin" value={link} onChange={setLink} inputMode="url" placeholder="https://" />
          <button disabled={!link.trim() || loading} className="btn btn-primary">{loading ? 'Looking…' : 'Find media'}</button>
        </form>
        <p className="mt-3 font-bold">Only download what you made or have permission to use. Saving other people’s work can break copyright law and the platform’s terms.</p>
        <p className="mt-2 text-sm text-(--muted)">
          Works with public posts only. The link goes to this site’s server, which fetches the post. For X, the post’s number is also sent to FxTwitter to find photos.
        </p>
      </Panel>
      {post && (
        <Panel title={`From ${post.platform}`}>
          <p className="mb-4 font-bold wrap-anywhere">{post.title}</p>
          <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {post.items.map((media, i) => <Item key={`${post.url}-${i}`} media={media} number={i + 1} url={post.url} name={fileName(post.title)} />)}
          </ul>
        </Panel>
      )}
    </div>
  );
}
