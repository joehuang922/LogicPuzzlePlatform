import { randomUUID } from "crypto";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";

/**
 * Collection covers live in our assets bucket, served from its CDN. A cover given
 * as any other URL (pasted in the web admin, typed on Android) or as a data URL is
 * copied in on save, so `cover_src` only ever points at our CDN and a cover
 * survives its source moving or blocking hotlinks.
 */

/** Largest cover we copy in. */
export const MAX_COVER_BYTES = 10 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 12_000;

/** The image types we store, and their file extensions (as in handlers/assets.ts). */
export const EXTENSION_BY_TYPE: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/svg+xml": "svg",
};

/** A cover that can't be copied in; the message is for the editor. */
export class CoverError extends Error {}

/** The image type of `bytes` from its leading bytes, or null if not one we store. */
export function sniffImageType(bytes: Uint8Array): string | null {
  const b = bytes;
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  const ascii = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
  if (b.length >= 6 && ascii(0, 4) === "GIF8") return "image/gif";
  if (b.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  const head = new TextDecoder().decode(b.subarray(0, 1024)).trimStart().toLowerCase();
  if ((head.startsWith("<svg") || head.startsWith("<?xml")) && head.includes("<svg")) return "image/svg+xml";
  return null;
}

export interface CoverStore {
  /** Our CDN origin, e.g. https://dxxxx.cloudfront.net (no trailing slash). */
  cdnUrl: string;
  /** Writes an object to the assets bucket. */
  put(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  /** Defaults to the global fetch. */
  fetch?: typeof fetch;
}

/** True when `src` is already served from our CDN. */
export function isOurCover(src: string, cdnUrl: string): boolean {
  return src.startsWith(`${cdnUrl.replace(/\/+$/, "")}/`);
}

async function download(url: URL, fetchImpl: typeof fetch): Promise<Uint8Array> {
  let res: Response;
  try {
    res = await fetchImpl(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: {
        // Shops serve images to browsers; some check the Referer against their own site.
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
        Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
        Referer: `${url.origin}/`,
      },
    });
  } catch (err) {
    const reason = err instanceof Error && err.name === "TimeoutError" ? "timed out" : "could not connect";
    throw new CoverError(`Couldn't download the cover from ${url.host} (${reason}). Upload the image file instead.`);
  }
  if (!res.ok) {
    throw new CoverError(
      `Couldn't download the cover from ${url.host} (HTTP ${res.status}). Upload the image file instead.`
    );
  }
  const declared = Number(res.headers.get("content-length") ?? 0);
  if (declared > MAX_COVER_BYTES) throw new CoverError("The cover image is larger than 10 MB.");
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length > MAX_COVER_BYTES) throw new CoverError("The cover image is larger than 10 MB.");
  return bytes;
}

function decodeDataUrl(src: string): Uint8Array {
  const m = /^data:([^;,]*)(;base64)?,(.*)$/s.exec(src);
  if (!m) throw new CoverError("The cover is a malformed data URL.");
  const bytes = m[2] ? Buffer.from(m[3], "base64") : Buffer.from(decodeURIComponent(m[3]), "utf8");
  if (bytes.length > MAX_COVER_BYTES) throw new CoverError("The cover image is larger than 10 MB.");
  return new Uint8Array(bytes);
}

/**
 * The `cover_src` to store for a cover the client sent: null for none, the URL as
 * is when it's already ours, otherwise our CDN URL of a copy. Throws CoverError
 * when the cover can't be read as an image.
 */
export async function ingestCover(src: unknown, store: CoverStore): Promise<string | null> {
  const value = typeof src === "string" ? src.trim() : "";
  if (!value) return null;
  if (isOurCover(value, store.cdnUrl)) return value;

  let bytes: Uint8Array;
  if (value.startsWith("data:")) {
    bytes = decodeDataUrl(value);
  } else {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      throw new CoverError("The cover must be an image URL or an uploaded file.");
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      throw new CoverError("The cover must be an http(s) image URL.");
    }
    bytes = await download(url, store.fetch ?? fetch);
  }

  const type = sniffImageType(bytes);
  if (!type) {
    throw new CoverError("The cover link isn't an image (JPEG, PNG, GIF, WebP or SVG). Upload the image file instead.");
  }
  const key = `covers/${randomUUID()}.${EXTENSION_BY_TYPE[type]}`;
  await store.put(key, bytes, type);
  return `${store.cdnUrl.replace(/\/+$/, "")}/${key}`;
}

/** The store for the assets bucket and its CDN. */
export function s3CoverStore(bucket: string, cdnUrl: string, s3 = new S3Client({})): CoverStore {
  return {
    cdnUrl,
    async put(key, bytes, contentType) {
      await s3.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: bytes,
          ContentType: contentType,
          // Keys are fresh UUIDs, so a copy never changes.
          CacheControl: "public, max-age=31536000, immutable",
        })
      );
    },
  };
}
