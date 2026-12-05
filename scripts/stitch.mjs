// Stitch chunk MP4s back into the full film, in order, with ffmpeg's concat demuxer and a stream copy
// (no re-encode: every chunk was rendered by scripts/render.mjs with identical codec settings — h264,
// crf 16, same size/fps — so the copy is frame-exact).
//   node scripts/stitch.mjs --name v1 [--film henry] [--dir out/henry] [--expect 10]
// Reads <dir>/<name>-chunk-<label>.mp4 files (as written by render.mjs --name <name>-chunk-<label>),
// writes <dir>/<name>.mp4. Fails loudly if a chunk is missing or the labels are not contiguous from 00.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (name, d) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : d;
};
const name = opt('--name', null);
if (!name) {
  console.error('Say which render: --name <render name>, as passed to render.mjs.');
  process.exit(2);
}
const dir = path.resolve(opt('--dir', path.join('out', opt('--film', 'henry'))));
const expect = opt('--expect', null);

const esc = (s) => s.replace(/'/g, `'\\''`);
try {
  const re = new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-chunk-(\\d+)\\.mp4$`);
  const found = fs
    .readdirSync(dir)
    .map((f) => {
      const m = f.match(re);
      return m ? { file: f, index: Number(m[1]) } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.index - b.index);
  if (!found.length) {
    console.error(`No chunk files ${name}-chunk-*.mp4 in ${dir}.`);
    process.exit(1);
  }
  if (expect !== null && found.length !== Number(expect)) {
    console.error(`Expected ${expect} chunks, found ${found.length} in ${dir}.`);
    process.exit(1);
  }
  for (let i = 0; i < found.length; i++) {
    if (found[i].index !== i) {
      console.error(`Chunk gap: expected index ${i}, found ${found.map((c) => c.index).join(', ')}.`);
      process.exit(1);
    }
  }
  const listPath = path.join(dir, `${name}-chunks.txt`);
  fs.writeFileSync(listPath, found.map((c) => `file '${esc(path.join(dir, c.file))}'`).join('\n') + '\n');
  const output = path.join(dir, `${name}.mp4`);
  execFileSync('ffmpeg', ['-y', '-f', 'concat', '-safe', '0', '-i', listPath, '-c', 'copy', output], { stdio: 'inherit' });
  const size = fs.statSync(output).size;
  if (!size) {
    console.error(`Stitch produced an empty file: ${output}`);
    process.exit(1);
  }
  console.log(`${output} stitched from ${found.length} chunks (${(size / 1e6).toFixed(1)} MB)`);
} catch (err) {
  console.error(`\nSTITCH FAILED: ${err?.stack || err}`);
  process.exit(1);
}
