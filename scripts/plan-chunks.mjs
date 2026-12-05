// Plan a chunked render: split a film's frames into N contiguous, non-overlapping ranges for parallel
// rendering on separate machines, then stitching back together (scripts/stitch.mjs).
//   node scripts/plan-chunks.mjs --id Henry [--chunks 10]
// Prints one JSON array to stdout: [{index, label, from, to}, ...] where from/to are INCLUSIVE frame
// numbers, matching the --from/--to semantics of scripts/render.mjs (Remotion's frameRange is inclusive
// on both ends). The total frame count comes from selectComposition — the same source render.mjs uses —
// never from a hardcoded number, so the plan stays right if the film's length changes.
import path from 'node:path';
import { bundle } from '@remotion/bundler';
import { selectComposition } from '@remotion/renderer';

const args = process.argv.slice(2);
const opt = (name, d) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : d;
};
const id = opt('--id', null);
if (!id) {
  console.error('Say which film: --id <composition id>, as in scripts/render.mjs.');
  process.exit(2);
}
const chunks = Number(opt('--chunks', 10));
if (!Number.isInteger(chunks) || chunks < 1) {
  console.error('--chunks must be a positive integer.');
  process.exit(2);
}
try {
  const inputProps = { film: id, quality: 1, scale: 1, captions: true, audio: false };
  // Remotion prints Chrome-download and bundling progress to stdout. The workflow captures this
  // script's stdout as the chunk plan JSON, so send ALL incidental stdout to stderr during the
  // work below and restore stdout only for the final JSON line.
  const origWrite = process.stdout.write.bind(process.stdout);
  process.stdout.write = (chunk, ...rest) => process.stderr.write(chunk, ...rest);
  let ranges;
  try {
    const serveUrl = await bundle({ entryPoint: path.resolve('src/index.ts'), publicDir: path.resolve('public') });
    const chromiumOptions = { gl: 'angle' };
    const composition = await selectComposition({ serveUrl, id, inputProps, chromiumOptions });
    const total = composition.durationInFrames;
    if (chunks > total) {
      console.error(`--chunks ${chunks} exceeds the film's ${total} frames.`);
      process.exit(2);
    }
    // Even split: the first (total % chunks) ranges get one extra frame. Ranges are contiguous and cover
    // frames 0..total-1 exactly once.
    const base = Math.floor(total / chunks);
    const rem = total % chunks;
    ranges = [];
    let from = 0;
    for (let i = 0; i < chunks; i++) {
      const len = base + (i < rem ? 1 : 0);
      ranges.push({ index: i, label: String(i).padStart(2, '0'), from, to: from + len - 1 });
      from += len;
    }
  } finally {
    process.stdout.write = origWrite;
  }
  console.log(JSON.stringify(ranges));
} catch (err) {
  console.error(`\nPLAN FAILED: ${err?.stack || err}`);
  process.exit(1);
}
