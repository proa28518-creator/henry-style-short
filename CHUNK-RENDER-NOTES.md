# Chunked parallel render — what changed and why

The old workflow rendered the whole film in one job (`node scripts/render.mjs --id Henry
--name v1` on a single runner). That run hit the 120-minute job timeout and GitHub cancelled
it. The render is now split into 10 chunks that render in parallel on 10 runners and are
stitched back together with ffmpeg.

## Frame count (source of truth)

`src/films/henry/index.ts` sets `duration: DURATION`, where `DURATION = W.end` in
`src/films/henry/film.ts` = last word end (49.21 s) + 0.45 s tail = **49.66 s**.
`src/Root.tsx` turns that into `durationInFrames = Math.round(duration * 30)` = **1490 frames**
(0–1489 at 30 fps). Nothing in the new code hardcodes 1490: the plan step reads
`composition.durationInFrames` from `selectComposition` — the exact source `render.mjs`
itself uses — and splits whatever it finds.

## New files

- `scripts/plan-chunks.mjs` — bundles the project and calls `selectComposition` exactly like
  `render.mjs`, then prints a JSON array of chunk ranges:
  `[{index, label, from, to}, ...]`. Ranges are inclusive on both ends (matching Remotion's
  `frameRange`, which `render.mjs --from/--to` already used), contiguous, non-overlapping, and
  cover `0 .. durationInFrames-1` exactly once. For 1490 frames / 10 chunks the split is even —
  149 frames per chunk:
  00: 0–148 · 01: 149–297 · 02: 298–446 · 03: 447–595 · 04: 596–744 ·
  05: 745–893 · 06: 894–1042 · 07: 1043–1191 · 08: 1192–1340 · 09: 1341–1489.
  (If the total is not divisible by the chunk count, the first `total % chunks` ranges get one
  extra frame.)
- `scripts/stitch.mjs` — collects `<name>-chunk-<label>.mp4` files from `out/henry/`, sorts them
  by chunk index, verifies the count (when `--expect` is given) and that indexes are contiguous
  from 00, then concatenates them **in order** with ffmpeg's concat demuxer and a stream copy
  (`ffmpeg -f concat -safe 0 -i list -c copy out/henry/<name>.mp4`). No re-encode: every chunk is
  rendered by the same `render.mjs` with identical settings (h264, crf 16, 1080×1920, 30 fps,
  picture only), so the copy is frame-exact. It fails loudly on a missing chunk rather than
  producing a short film.

`scripts/render.mjs` needed no changes — it already supported `--from/--to` (inclusive frame
range). Chunks are just `render.mjs --name <name>-chunk-<label> --from F --to T`, so quality,
motion blur, captions and GL handling are identical to the old full render.

## Workflow (`.github/workflows/render.yml`)

Inputs (`mode`, `name`, `frames`) and `permissions: contents: read` are unchanged.

- `mode=stills` → the `stills` job, exactly as before.
- `mode=render` → three jobs:
  1. `plan` (30 min): checkout, Node 20, `npm ci`, the `angle`→`swangle` sed applied to
     `scripts/plan-chunks.mjs` + `remotion.config.ts`, then runs the plan script and exposes
     `ranges` (JSON) and `count` as job outputs.
  2. `chunks` (60 min each, `max-parallel: 10`, `fail-fast: false`): a matrix over the planned
     ranges. Each job checks out, installs, applies the sed to `scripts/render.mjs` +
     `remotion.config.ts`, typechecks, renders its chunk, and uploads it as artifact
     `henry-chunk-<name>-<label>`.
  3. `stitch` (30 min): downloads all `henry-chunk-<name>-*` artifacts merged into `out/henry/`,
     runs `node scripts/stitch.mjs --name <name> --expect <count>`, and uploads the result as
     `henry-picture-<name>` (same artifact name/path as the old workflow).

## Validation done locally (no renders — code only)

- `node --check` on `plan-chunks.mjs`, `stitch.mjs`, `render.mjs`: OK.
- Workflow YAML parses.
- Range-split arithmetic verified against the real total: 10 × 149 frames, contiguous,
  covering 0–1489.
- `npm run typecheck`: clean.
- `stitch.mjs` against an empty directory fails with exit 1 and a clear message (no silent
  short film).
