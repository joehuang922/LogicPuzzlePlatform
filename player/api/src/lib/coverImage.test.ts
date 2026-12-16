import { describe, expect, it } from "vitest";
import { CoverError, CoverStore, MAX_COVER_BYTES, ingestCover, isOurCover, sniffImageType } from "./coverImage";

const CDN = "https://cdn.example.net";
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function memoryStore(fetchImpl?: typeof fetch) {
  const puts: { key: string; bytes: Uint8Array; contentType: string }[] = [];
  const store: CoverStore = {
    cdnUrl: CDN,
    fetch: fetchImpl,
    async put(key, bytes, contentType) {
      puts.push({ key, bytes, contentType });
    },
  };
  return { store, puts };
}

function fetchReturning(status: number, bytes: Uint8Array, headers: Record<string, string> = {}): typeof fetch {
  return (async () => new Response(bytes, { status, headers })) as typeof fetch;
}

describe("sniffImageType", () => {
  it("tells the stored image types by their leading bytes", () => {
    expect(sniffImageType(JPEG)).toBe("image/jpeg");
    expect(sniffImageType(PNG)).toBe("image/png");
    expect(sniffImageType(new TextEncoder().encode("GIF89a...."))).toBe("image/gif");
    expect(sniffImageType(new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 "))).toBe("image/webp");
    expect(sniffImageType(new TextEncoder().encode('<?xml version="1.0"?><svg></svg>'))).toBe("image/svg+xml");
  });

  it("rejects anything else, such as an HTML page", () => {
    expect(sniffImageType(new TextEncoder().encode("<!DOCTYPE html><html>"))).toBeNull();
    expect(sniffImageType(new Uint8Array())).toBeNull();
  });
});

describe("ingestCover", () => {
  it("stores no cover for an empty value", async () => {
    const { store, puts } = memoryStore();
    expect(await ingestCover(undefined, store)).toBeNull();
    expect(await ingestCover("  ", store)).toBeNull();
    expect(puts).toHaveLength(0);
  });

  it("keeps a cover already on our CDN", async () => {
    const { store, puts } = memoryStore();
    expect(await ingestCover(` ${CDN}/covers/a.jpg `, store)).toBe(`${CDN}/covers/a.jpg`);
    expect(puts).toHaveLength(0);
    expect(isOurCover(`${CDN}.evil.com/x.jpg`, CDN)).toBe(false);
  });

  it("copies an outside image URL into the bucket, typed by its bytes", async () => {
    const { store, puts } = memoryStore(fetchReturning(200, PNG, { "content-type": "application/octet-stream" }));
    const url = await ingestCover("https://shop.example.jp/cover.jpg", store);
    expect(url).toMatch(new RegExp(`^${CDN}/covers/[0-9a-f-]{36}\\.png$`));
    expect(puts).toHaveLength(1);
    expect(puts[0].contentType).toBe("image/png");
    expect(url).toBe(`${CDN}/${puts[0].key}`);
  });

  it("copies a data URL", async () => {
    const { store, puts } = memoryStore();
    const url = await ingestCover(`data:image/jpeg;base64,${Buffer.from(JPEG).toString("base64")}`, store);
    expect(url).toMatch(/\.jpg$/);
    expect(puts[0].bytes).toEqual(JPEG);
  });

  it("refuses what it can't read as an image", async () => {
    const html = new TextEncoder().encode("<html>blocked</html>");
    const cases: [string, typeof fetch | undefined][] = [
      ["https://shop.example.jp/a.jpg", fetchReturning(403, JPEG)],
      ["https://shop.example.jp/a.jpg", fetchReturning(200, html)],
      ["https://shop.example.jp/a.jpg", fetchReturning(200, JPEG, { "content-length": String(MAX_COVER_BYTES + 1) })],
      ["https://shop.example.jp/a.jpg", (async () => { throw new TypeError("fetch failed"); }) as typeof fetch],
      ["not a url", undefined],
      ["ftp://example.jp/a.jpg", undefined],
    ];
    for (const [src, f] of cases) {
      const { store, puts } = memoryStore(f);
      await expect(ingestCover(src, store)).rejects.toBeInstanceOf(CoverError);
      expect(puts).toHaveLength(0);
    }
  });
});
