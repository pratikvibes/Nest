/* Download the original file(s), or copy a photo to the clipboard. */
import { isLocalMode } from './mode';

export function downloadPhotos(photos) {
  photos.forEach((p, i) => {
    setTimeout(() => {
      const a = document.createElement('a');
      a.href = p.u !== undefined || isLocalMode() ? p.src : `/api/media/${p.id}?download=1`; // local mode: the saved file's blob: URL
      a.download = p.name || 'photo';
      document.body.appendChild(a);
      a.click();
      a.remove();
    }, i * 450); // a short gap so the browser lets every file through
  });
}

async function asPng(url) {
  const blob = await (await fetch(url)).blob();
  if (blob.type === 'image/png') return blob;
  const bmp = await createImageBitmap(blob);
  const c = document.createElement('canvas');
  c.width = bmp.width; c.height = bmp.height;
  c.getContext('2d').drawImage(bmp, 0, 0);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('png'))), 'image/png'));
}

/* A photo is copied as a picture you can paste anywhere. A video can't go on the clipboard, so its link is copied. Returns 'image' | 'link'. */
export async function copyPhoto(photo) {
  if (photo.kind === 'image' && navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': asPng(photo.src) })]);
      return 'image';
    } catch (e) { /* fall back to the link */ }
  }
  await navigator.clipboard.writeText(new URL(photo.src, window.location.origin).href);
  return 'link';
}
