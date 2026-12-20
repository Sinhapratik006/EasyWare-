const MAX_SIDE = 2400;

// Reads any picture the browser can show. Redrawing it applies the camera's rotation, which PDF and PowerPoint ignore.
export async function readPicture(file) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch (cause) {
    throw new Error('This picture could not be read. Try a PNG or JPG.', { cause });
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const jpeg = file.type === 'image/jpeg';
  return { src: canvas.toDataURL(jpeg ? 'image/jpeg' : 'image/png', 0.92), ext: jpeg ? 'jpeg' : 'png', w: canvas.width, h: canvas.height };
}

export const dataUrlBytes = url => Uint8Array.from(atob(url.split(',')[1]), char => char.charCodeAt(0));
