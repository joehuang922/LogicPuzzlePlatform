export function extractBase64(dataUrl: string): string {
  return dataUrl.split(",")[1];
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("Failed to read blob"));
    reader.readAsDataURL(blob);
  });
}

// Lambda Function URLs take at most 6 MB per request.
const MAX_BASE64 = 4_500_000;
// Phone browsers refuse canvases much over 16 megapixels.
const MAX_CANVAS_AREA = 16_000_000;

export function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load the image"));
    img.src = url;
  });
}

/**
 * The image as base64 JPEG for the parser. Sent as is when small enough;
 * otherwise re-encoded, scaled down only as far as a phone's canvas limit
 * (and then the request size) needs.
 */
export async function encodeForParser(file: File, img: HTMLImageElement): Promise<{ base64: string; scale: number }> {
  const original = extractBase64(
    await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result as string);
      r.onerror = () => reject(r.error);
      r.readAsDataURL(file);
    }),
  );
  const w = img.naturalWidth, h = img.naturalHeight;
  // A phone photo's EXIF rotation is applied by the browser but not by the
  // parser: re-encode those too, so both see the same upright pixels.
  const isJpeg = file.type === "image/jpeg" || /\.jpe?g$/i.test(file.name);
  if (original.length <= MAX_BASE64 && w * h <= MAX_CANVAS_AREA && !(isJpeg && (await hasExifRotation(file)))) {
    return { base64: original, scale: 1 };
  }
  let shrink = Math.min(1, Math.sqrt(MAX_CANVAS_AREA / (w * h)));
  for (let attempt = 0; attempt < 4; attempt++, shrink *= 0.85) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(w * shrink);
    canvas.height = Math.round(h * shrink);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const q of [0.92, 0.85, 0.78]) {
      const b64 = extractBase64(canvas.toDataURL("image/jpeg", q));
      if (b64.length <= MAX_BASE64) return { base64: b64, scale: w / canvas.width };
    }
  }
  throw new Error("Image too large to send, even re-compressed: crop it closer");
}

/** A JPEG whose EXIF orientation tag asks for a turn or flip (tag value 2–8). */
async function hasExifRotation(file: File): Promise<boolean> {
  const buf = new DataView(await file.slice(0, 128 * 1024).arrayBuffer());
  if (buf.byteLength < 4 || buf.getUint16(0) !== 0xffd8) return false;
  let off = 2;
  while (off + 4 <= buf.byteLength) {
    const marker = buf.getUint16(off);
    const size = buf.getUint16(off + 2);
    if (marker === 0xffe1 && off + 10 <= buf.byteLength && buf.getUint32(off + 4) === 0x45786966) {
      const t = off + 10; // TIFF header
      if (t + 8 > buf.byteLength) return false;
      const le = buf.getUint16(t) === 0x4949;
      const ifd = t + buf.getUint32(t + 4, le);
      if (ifd + 2 > buf.byteLength) return false;
      const n = buf.getUint16(ifd, le);
      for (let i = 0; i < n; i++) {
        const e = ifd + 2 + i * 12;
        if (e + 10 > buf.byteLength) return false;
        if (buf.getUint16(e, le) === 0x0112) return buf.getUint16(e + 8, le) > 1;
      }
      return false;
    }
    if ((marker & 0xff00) !== 0xff00) return false;
    off += 2 + size;
  }
  return false;
}
