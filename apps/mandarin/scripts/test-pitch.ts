// Tests lib/pitch.ts on the native syllables: the file name says the tone (cmn-ma3.mp3 = tone 3),
// so we can count how often the engine's guess is right. Needs ffmpeg to decode mp3.
// Then checks every drill in content/drills.json: its native line must exist, and a one-syllable drill's
// line must look like its tone (a drill that teaches the wrong shape is worse than no drill).
// Run: npm run test:pitch            (all ~1,640 syllables, about a minute)
//      npm run test:pitch -- 200     (first 200, quick check)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import drills from "../content/drills.json" with { type: "json" };
import { SAMPLE_RATE, guessTone, medianHz, pitchTrack, toShape } from "../lib/pitch.ts";

const TARGET = 0.9; // the plan's bar: the engine must get ≥ 90% of native tones right

const audioRoot = path.join(process.env.APP_DATA_DIR ?? path.join(import.meta.dirname, "..", "data"), "audio-cmn", "64k");
const dir = path.join(audioRoot, "syllabs");
const limit = Number(process.argv[2]) || Infinity;
const files = fs
  .readdirSync(dir)
  .filter((f) => /^cmn-[a-z]+[1-4]\.mp3$/.test(f))
  .sort()
  .slice(0, limit);

function decode(file: string): Float32Array {
  const raw = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-ac", "1", "-ar", String(SAMPLE_RATE), "-f", "f32le", "-"], {
    maxBuffer: 64 << 20,
  });
  return new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
}

// pass 1: pitch tracks, and the speaker's normal voice (median over all files)
const started = Date.now();
const tracks = files.map((f, i) => {
  if (i && i % 200 === 0) console.log(`  decoded ${i}/${files.length} (${((Date.now() - started) / 1000).toFixed(0)}s)`);
  return { file: f, tone: Number(f.match(/([1-4])\.mp3$/)![1]), frames: pitchTrack(decode(path.join(dir, f))) };
});
const medians = tracks.map((t) => medianHz(t.frames)).filter(Number.isFinite).sort((a, b) => a - b);
const speakerHz = medians[medians.length >> 1];

// pass 2: guess each tone
const confusion = [1, 2, 3, 4].map(() => [0, 0, 0, 0]);
const wrong: string[] = [];
let noPitch = 0;
let heldRight = 0, heldTotal = 0; // guessTone's limits were read off every 3rd file; the rest is the honest score
for (const [i, t] of tracks.entries()) {
  const shape = toShape(t.frames, speakerHz, 20);
  if (!shape) {
    noPitch++;
    continue;
  }
  const g = guessTone(shape);
  confusion[t.tone - 1][g - 1]++;
  if (i % 3 !== 0) {
    heldTotal++;
    if (g === t.tone) heldRight++;
  }
  if (g !== t.tone) wrong.push(`${t.file} → T${g}`);
}

const total = tracks.length - noPitch;
const right = confusion.reduce((s, row, i) => s + row[i], 0);
console.log(`\nspeaker's normal voice: ${speakerHz.toFixed(0)} Hz · ${tracks.length} files · no pitch found in ${noPitch}`);
console.log("\nrows = real tone, columns = guessed tone");
console.log("        T1    T2    T3    T4    right");
confusion.forEach((row, i) => {
  const n = row.reduce((a, b) => a + b, 0);
  console.log(`  T${i + 1}  ${row.map((v) => String(v).padStart(4)).join("  ")}    ${((row[i] / n) * 100).toFixed(0)}%`);
});
console.log(`\noverall: ${right}/${total} = ${((right / total) * 100).toFixed(1)}% (target ${TARGET * 100}%)`);
console.log(`held out (files not used to set the limits): ${heldRight}/${heldTotal} = ${((heldRight / heldTotal) * 100).toFixed(1)}%`);
console.log(`some misses: ${wrong.slice(0, 12).join(", ")}`);

// drills: every native line must be usable
const REF_HZ = { syllabs: 252, hsk: 257 }; // same as lib/drills.ts NATIVE_REF_HZ
const badDrills: string[] = [];
for (const g of drills.groups) {
  for (const it of g.items) {
    const frames = pitchTrack(decode(path.join(audioRoot, it.audio)));
    const shape = toShape(frames, it.audio.startsWith("hsk/") ? REF_HZ.hsk : REF_HZ.syllabs, 20);
    if (!shape) badDrills.push(`${g.id}: ${it.text} (${it.audio}) → no pitch found`);
    else if (it.tones.length === 1 && it.tones[0] > 0 && guessTone(shape) !== it.tones[0])
      badDrills.push(`${g.id}: ${it.text} (${it.audio}) → line looks like T${guessTone(shape)}, not T${it.tones[0]}`);
  }
}
console.log(`\ndrills: ${badDrills.length ? `${badDrills.length} with a bad native line` : "all native lines usable"}`);
if (badDrills.length) console.log("  " + badDrills.join("\n  "));

if (heldRight / heldTotal < TARGET || badDrills.length) process.exit(1);
