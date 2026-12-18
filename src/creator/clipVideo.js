import { coverImage, fitText, loadFonts } from './studio';

export const CLIP_SIZES = {
  '9:16': { w: 720, h: 1280 },
  '1:1': { w: 1080, h: 1080 },
  '16:9': { w: 1280, h: 720 },
};

const FORMATS = [
  ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'mp4'],
  ['video/webm;codecs=vp9,opus', 'webm'],
  ['video/webm;codecs=vp8,opus', 'webm'],
  ['video/webm', 'webm'],
];

const once = (target, event) => new Promise((resolve, reject) => {
  target.addEventListener(event, resolve, { once: true });
  target.addEventListener('error', () => reject(new Error('This browser cannot play that file. Try an MP4 or WebM file.')), { once: true });
});

function drawFrame(ctx, video, { w, h }, { time, captions, hook, title, focus }) {
  ctx.fillStyle = '#17204a';
  ctx.fillRect(0, 0, w, h);
  const pad = w * 0.06;
  if (video.videoWidth) {
    coverImage(ctx, video, { x: 0, y: 0, w, h }, video.videoWidth, video.videoHeight, focus);
  } else {
    // Audio only: show the title instead of a picture.
    fitText(ctx, title, { x: pad, y: h * 0.25, w: w - pad * 2, h: h * 0.3 },
      { font: 'Bangers', color: '#ffd83d', maxSize: w * 0.13, align: 'center' });
  }
  if (hook && time < 3) {
    fitText(ctx, hook, { x: pad, y: h * 0.08, w: w - pad * 2, h: h * 0.2 },
      { font: 'Bangers', color: '#ffd83d', stroke: '#141414', maxSize: w * 0.11, align: 'center', valign: 'top' });
  }
  const caption = captions.find(c => time >= c.start && time < c.end);
  if (caption) {
    fitText(ctx, caption.text, { x: pad, y: h * 0.68, w: w - pad * 2, h: h * 0.16 },
      { font: 'Anton', color: '#ffffff', stroke: '#141414', maxSize: w * 0.085, align: 'center' });
  }
}

// Records start..end of a local file by playing it into a canvas, so it takes as long as the clip lasts.
export async function renderClip(url, options) {
  const { start, end, ratio, captions = [], onProgress, signal } = options;
  const format = window.MediaRecorder && FORMATS.find(([type]) => MediaRecorder.isTypeSupported(type));
  if (!format) throw new Error('This browser cannot record video. Try a recent Chrome, Edge or Firefox.');

  const size = CLIP_SIZES[ratio];
  const video = document.createElement('video');
  video.playsInline = true;
  const audio = new AudioContext();
  let frame;
  let onVisibility;

  try {
    const ready = once(video, 'loadeddata');
    video.src = url;
    await Promise.all([ready, loadFonts(['Bangers', 'Anton']), audio.resume()]);
    if (start >= video.duration) throw new Error('This clip starts after the end of the file.');
    const stop = Math.min(end, video.duration);
    if (start > 0) {
      const seeked = once(video, 'seeked');
      video.currentTime = start;
      await seeked;
    }

    const canvas = Object.assign(document.createElement('canvas'), { width: size.w, height: size.h });
    const ctx = canvas.getContext('2d');
    const draw = () => drawFrame(ctx, video, size, { ...options, captions, time: video.currentTime - start });
    draw();

    // Sound goes only into the recording, not to the speakers.
    const sound = audio.createMediaStreamDestination();
    audio.createMediaElementSource(video).connect(sound);
    const stream = new MediaStream([...canvas.captureStream(30).getVideoTracks(), ...sound.stream.getAudioTracks()]);
    const recorder = new MediaRecorder(stream, { mimeType: format[0], videoBitsPerSecond: 6_000_000 });
    const chunks = [];
    recorder.ondataavailable = e => e.data.size && chunks.push(e.data);

    // Browsers stop drawing in hidden tabs, so wait until the tab is visible again.
    onVisibility = () => {
      if (document.hidden) {
        video.pause();
        if (recorder.state === 'recording') recorder.pause();
      } else {
        if (recorder.state === 'paused') recorder.resume();
        video.play();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    const finished = new Promise((resolve, reject) => {
      recorder.onstop = resolve;
      recorder.onerror = e => reject(e.error ?? new Error('Recording failed'));
    });
    recorder.start(1000);
    await video.play();

    const step = () => {
      draw();
      onProgress?.(Math.min(1, (video.currentTime - start) / (stop - start)));
      if (signal?.aborted || video.ended || video.currentTime >= stop) {
        video.pause();
        if (recorder.state !== 'inactive') recorder.stop();
      } else frame = requestAnimationFrame(step);
    };
    step();
    await finished;
    if (signal?.aborted) return null;
    return { blob: new Blob(chunks, { type: format[0].split(';')[0] }), extension: format[1] };
  } finally {
    cancelAnimationFrame(frame);
    if (onVisibility) document.removeEventListener('visibilitychange', onVisibility);
    video.pause();
    video.removeAttribute('src');
    video.load();
    audio.close();
  }
}
