// Find my photo: face detection + "face prints" (128 numbers per face), done in the browser.
// Library: face-api.js (vladmandic build, MIT), loaded from jsDelivr only when it is needed (~13 MB, cached by the browser).
const VER = '1.7.15';
const LIB = `https://cdn.jsdelivr.net/npm/@vladmandic/face-api@${VER}/dist/face-api.esm.js`;
const MODELS = `https://cdn.jsdelivr.net/npm/@vladmandic/face-api@${VER}/model/`;
let fa = null, loading = null;

export function load() {
  if (!loading) {
    loading = (async () => {
      fa = await import(LIB);
      try { await fa.tf.setBackend('webgl'); } catch { /* falls back to CPU */ }
      await fa.tf.ready();
      await Promise.all([
        fa.nets.ssdMobilenetv1.loadFromUri(MODELS),
        fa.nets.faceLandmark68Net.loadFromUri(MODELS),
        fa.nets.faceRecognitionNet.loadFromUri(MODELS),
      ]);
    })();
    loading.catch(() => { loading = null; });
  }
  return loading;
}

// Draw the picture at most `max` px wide/high (keeps phone photos upright)
async function toCanvas(blob, max) {
  const bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' });
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close && bmp.close();
  return c;
}

const enc = (desc) => {
  const b = new Uint8Array(new Float32Array(desc).buffer); let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s);
};

async function detect(blob, max, minConfidence) {
  await load();
  const c = await toCanvas(blob, max);
  const res = await fa.detectAllFaces(c, new fa.SsdMobilenetv1Options({ minConfidence, maxResults: 150 })).withFaceLandmarks().withFaceDescriptors();
  c.width = c.height = 0;
  return res;
}

/** All faces in a photo -> array of base64 face prints (tiny/blurry faces are ignored). */
export async function facePrints(blob) {
  const res = await detect(blob, 1600, 0.5);
  return res.filter((r) => r.detection.box.width >= 36 && r.detection.box.height >= 36).map((r) => enc(r.descriptor));
}

/** The main (largest) face in a selfie -> one base64 face print, or '' when no face is found. */
export async function selfiePrint(blob) {
  const res = await detect(blob, 1024, 0.4);
  if (!res.length) return '';
  res.sort((a, b) => b.detection.box.area - a.detection.box.area);
  return enc(res[0].descriptor);
}
