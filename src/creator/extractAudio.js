// Turns the sound of a video into an MP3 in the browser. The file is read in pieces, so large videos work too.
const RATES = [8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000]; // All that MP3 allows.

export async function openMedia(file) {
  const { ALL_FORMATS, BlobSource, Input } = await import('mediabunny');
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track) throw new Error('This video has no sound.');
    if (!await track.canDecode()) throw new Error('This browser cannot read the sound in this file. Try Chrome or Edge, or a video saved as MP4.');
    return { input, track, name: file.name, duration: await input.computeDuration([track]) };
  } catch (error) {
    input.dispose();
    if (/^This (video|browser)/.test(error.message)) throw error;
    throw new Error('This file could not be read. Try an MP4, MOV, WebM or MKV video.', { cause: error });
  }
}

// Returns an MP3 blob, or null when it was stopped. kbps is the sound quality. start and end are in seconds.
export async function toMp3({ input, track }, { kbps, start, end, onProgress, signal }) {
  const { BufferTarget, Conversion, Mp3OutputFormat, Output, Quality, canEncodeAudio } = await import('mediabunny');
  if (!await canEncodeAudio('mp3')) (await import('@mediabunny/mp3-encoder')).registerMp3Encoder();

  const output = new Output({ format: new Mp3OutputFormat(), target: new BufferTarget() });
  const rate = await track.getSampleRate();
  const conversion = await Conversion.init({
    input, output, tracks: 'primary', trim: { start, end }, showWarnings: false,
    video: { discard: true },
    audio: {
      codec: 'mp3', quality: new Quality({ bitrate: kbps * 1000, bitrateMode: 'constant' }), forceTranscode: true,
      numberOfChannels: Math.min(2, await track.getNumberOfChannels()), sampleRate: RATES.includes(rate) ? rate : 44100,
    },
  });
  if (!conversion.isValid) throw new Error('The sound in this file cannot be turned into an MP3.');
  conversion.onProgress = onProgress;
  const stop = () => conversion.cancel();
  signal.addEventListener('abort', stop);
  try {
    if (signal.aborted) return null;
    await conversion.execute();
  } catch (error) {
    if (signal.aborted) return null;
    throw error;
  } finally {
    signal.removeEventListener('abort', stop);
  }
  return new Blob([output.target.buffer], { type: 'audio/mpeg' });
}
