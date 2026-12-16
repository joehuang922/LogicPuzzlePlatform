/**
 * Copy collection covers that still point at outside sites into the assets bucket,
 * and point `cover_src` at our CDN copy. New covers are copied on save by
 * handlers/collections.ts (lib/coverImage.ts); this moves the ones saved before.
 *
 * Usage (from player/api):
 *   npx tsx src/scripts/backfill-covers.ts            # dry run: download and check each, write nothing
 *   npx tsx src/scripts/backfill-covers.ts --commit   # copy into the bucket and update cover_src
 *   npx tsx src/scripts/backfill-covers.ts --id 30 --from ~/Downloads/cover.jpg --commit
 *       # replace one collection's cover from a local file or another URL
 *
 * Reads the Aurora credentials, AWS profile, ASSETS_BUCKET and ASSETS_CDN_URL from
 * player/api/.env.local (db.ts reads its ARNs at import time, so it is imported
 * after the env is loaded).
 */
import { resolve } from "node:path";
import { readFileSync } from "node:fs";

function loadEnvOverriding(path: string): void {
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    let value = trimmed.slice(eq + 1).trim();
    if (/^(".*"|'.*')$/.test(value)) value = value.slice(1, -1);
    process.env[trimmed.slice(0, eq).trim()] = value;
  }
}

interface Args {
  commit: boolean;
  id: number | null;
  from: string | null;
}

function parseArgs(argv: string[]): Args {
  const args: Args = { commit: false, id: null, from: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--commit") args.commit = true;
    else if (a === "--id") args.id = Number(argv[++i]);
    else if (a === "--from") args.from = argv[++i];
    else {
      console.error(`Unknown argument: ${a}`);
      process.exit(2);
    }
  }
  if (args.from && !args.id) {
    console.error("--from needs --id");
    process.exit(2);
  }
  return args;
}

/** Pixel size of a JPEG, PNG, GIF or WebP, or null. */
function imageSize(b: Uint8Array): { w: number; h: number } | null {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b[0] === 0x89 && b[1] === 0x50) return { w: dv.getUint32(16), h: dv.getUint32(20) };
  if (b[0] === 0x47 && b[1] === 0x49) return { w: dv.getUint16(6, true), h: dv.getUint16(8, true) };
  if (b[0] === 0xff && b[1] === 0xd8) {
    for (let i = 2; i + 9 < b.length; ) {
      if (b[i] !== 0xff) { i++; continue; }
      const marker = b[i + 1];
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { h: dv.getUint16(i + 5), w: dv.getUint16(i + 7) };
      }
      i += 2 + dv.getUint16(i + 2);
    }
    return null;
  }
  const tag = String.fromCharCode(...b.subarray(12, 16));
  if (tag === "VP8X") return { w: 1 + (b[24] | (b[25] << 8) | (b[26] << 16)), h: 1 + (b[27] | (b[28] << 8) | (b[29] << 16)) };
  if (tag === "VP8 ") return { w: dv.getUint16(26, true) & 0x3fff, h: dv.getUint16(28, true) & 0x3fff };
  if (tag === "VP8L") {
    const bits = dv.getUint32(21, true);
    return { w: 1 + (bits & 0x3fff), h: 1 + ((bits >> 14) & 0x3fff) };
  }
  return null;
}

/** Covers narrower than this look soft on a phone's collection card. */
const SMALL_WIDTH = 300;

async function main() {
  const args = parseArgs(process.argv.slice(2));
  loadEnvOverriding(resolve(__dirname, "../../.env.local"));
  const bucket = process.env.ASSETS_BUCKET;
  const cdnUrl = process.env.ASSETS_CDN_URL;
  if (!bucket || !cdnUrl) {
    console.error("Set ASSETS_BUCKET and ASSETS_CDN_URL in player/api/.env.local (PuzzleAssetsStack outputs).");
    process.exit(2);
  }
  const { executeStatement } = await import("../lib/db");
  const { CoverError, ingestCover, isOurCover, s3CoverStore } = await import("../lib/coverImage");

  const real = s3CoverStore(bucket, cdnUrl);
  let lastBytes: Uint8Array | null = null;
  const store = {
    cdnUrl,
    async put(key: string, bytes: Uint8Array, contentType: string) {
      lastBytes = bytes;
      if (args.commit) await real.put(key, bytes, contentType);
    },
  };

  const rows = (
    await executeStatement(
      `SELECT id, name, cover_src FROM puzzle_collections
       WHERE cover_src IS NOT NULL AND cover_src <> ''${args.id ? " AND id = :id" : ""} ORDER BY id`,
      args.id ? [{ name: "id", value: { longValue: args.id } }] : []
    )
  ).records as { id: number; name: string; cover_src: string }[];

  console.log(`Mode: ${args.commit ? "COMMIT" : "DRY RUN"}\n`);
  const problems: string[] = [];
  let moved = 0;
  for (const row of rows) {
    let source = args.from ?? row.cover_src;
    if (!args.from && isOurCover(source, cdnUrl)) continue;
    if (args.from && !/^(https?|data):/.test(source)) {
      const path = source.replace(/^~(?=\/)/, process.env.HOME ?? "~");
      source = `data:;base64,${readFileSync(path).toString("base64")}`;
    }
    lastBytes = null;
    const label = `#${row.id} ${row.name}`;
    try {
      const url = await ingestCover(source, store);
      const size = lastBytes ? imageSize(lastBytes) : null;
      const kb = lastBytes ? Math.round((lastBytes as Uint8Array).length / 1024) : 0;
      const dims = size ? `${size.w}x${size.h}` : "?x?";
      console.log(`ok   ${label}  ${dims} ${kb}KB  ${args.commit ? `-> ${url}` : ""}`);
      if (size && size.w < SMALL_WIDTH) problems.push(`${label}: small image (${dims}) from ${row.cover_src}`);
      if (args.commit) {
        await executeStatement(
          "UPDATE puzzle_collections SET cover_src = :url WHERE id = :id AND cover_src = :old",
          [
            { name: "url", value: { stringValue: url! } },
            { name: "id", value: { longValue: row.id } },
            { name: "old", value: { stringValue: row.cover_src } },
          ]
        );
        moved++;
      }
    } catch (err) {
      if (!(err instanceof CoverError)) throw err;
      console.log(`FAIL ${label}  ${err.message}`);
      problems.push(`${label}: ${err.message} (${row.cover_src})`);
    }
  }

  console.log(`\n${args.commit ? `Moved ${moved} cover(s).` : "Dry run: nothing written."}`);
  if (problems.length) {
    console.log("\nNeeds a look:");
    for (const p of problems) console.log(`  ${p}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
