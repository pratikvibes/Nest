/* Finds faces in a picture, in the browser (face-api.js). Nothing is sent anywhere: the picture is read here, and only
   small fingerprints (128 numbers per face) are saved. The models (~13 MB) are downloaded once, only when scanning starts, and then cached. */
import { cropRect, encodeEmb } from './faceMath.mjs';

const MODEL_URL = '/models';
const MAX_SIDE = 800;      // bigger pictures are shrunk for detection (the slow part)
const MIN_SCORE = 0.6;     // how sure the detector must be that it is a face
const MIN_FACE_PX = 24;    // smaller faces are too blurry to tell apart

let enginePromise = null;
export function loadEngine() {
  if (!enginePromise) {
    enginePromise = (async () => {
      const faceapi = await import('@vladmandic/face-api');
      const tf = faceapi.tf;
      let ok = false;
      try { ok = await tf.setBackend('webgl'); } catch (e) { ok = false; }
      if (!ok) await tf.setBackend('cpu'); // slower, but works everywhere
      await tf.ready();
      await Promise.all([
        faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL),
        faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
        faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
      ]);
      return faceapi;
    })().catch((e) => { enginePromise = null; throw e; });
  }
  return enginePromise;
}

export function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image'));
    img.src = url;
  });
}

/* Every face in one picture: [{ b: [x, y, w, h] (fractions of the picture), e: fingerprint, score }] */
export async function detectFaces(url) {
  const faceapi = await loadEngine();
  const img = await loadImage(url);
  let input = img;
  let W = img.naturalWidth; let H = img.naturalHeight;
  if (!W || !H) return [];
  const long = Math.max(W, H);
  if (long > MAX_SIDE) {
    const k = MAX_SIDE / long;
    const c = document.createElement('canvas');
    c.width = Math.round(W * k); c.height = Math.round(H * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    input = c; W = c.width; H = c.height;
  }
  const found = await faceapi
    .detectAllFaces(input, new faceapi.SsdMobilenetv1Options({ minConfidence: MIN_SCORE, maxResults: 12 }))
    .withFaceLandmarks()
    .withFaceDescriptors();
  const out = [];
  for (const d of found) {
    const { x, y, width, height } = d.detection.box;
    if (width < MIN_FACE_PX || height < MIN_FACE_PX) continue;
    out.push({ b: [x / W, y / H, width / W, height / H], e: encodeEmb(d.descriptor), score: d.detection.score });
  }
  return out;
}

/* A small square picture of one face (a data-URL) to use as a circle's icon. */
export async function cropFaceDataUrl(url, box, size = 128) {
  const img = await loadImage(url);
  const W = img.naturalWidth; const H = img.naturalHeight;
  const r = cropRect(box, W, H);
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = '#ddd';
  g.fillRect(0, 0, size, size);
  g.drawImage(img, r.x, r.y, r.side, r.side, 0, 0, size, size);
  return c.toDataURL('image/jpeg', 0.82);
}

/* A small square picture cut from the middle of a photo (a data-URL), to use as a circle's icon. */
export async function squareDataUrl(url, size = 160) {
  const img = await loadImage(url);
  const W = img.naturalWidth; const H = img.naturalHeight;
  const side = Math.min(W, H);
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = '#ddd';
  g.fillRect(0, 0, size, size);
  g.drawImage(img, (W - side) / 2, (H - side) / 2, side, side, 0, 0, size, size);
  return c.toDataURL('image/jpeg', 0.82);
}
