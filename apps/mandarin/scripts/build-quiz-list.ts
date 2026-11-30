// Builds content/quiz-syllables.json: the native syllables the ear quiz may play.
// Leaves out clipped recordings (under 100 ms of voice, e.g. shu4): you can't hear a tone that isn't there.
// It does NOT filter by tone guess: hard-but-correct sounds are exactly what the quiz should train.
// Run: npm run build:quiz   (about a minute; needs ffmpeg and data/audio-cmn)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { SAMPLE_RATE, pitchTrack } from "../lib/pitch.ts";

const MIN_VOICED_MS = 100;
const dir = path.join(process.env.APP_DATA_DIR ?? path.join(import.meta.dirname, "..", "data"), "audio-cmn", "64k", "syllabs");
const files = fs.readdirSync(dir).filter((f) => /^cmn-[a-z]+[1-4]\.mp3$/.test(f)).sort();

const keep: string[] = [];
const dropped: string[] = [];
for (const [i, f] of files.entries()) {
  if (i && i % 400 === 0) console.log(`  ${i}/${files.length}`);
  const raw = execFileSync("ffmpeg", ["-v", "error", "-i", path.join(dir, f), "-ac", "1", "-ar", String(SAMPLE_RATE), "-f", "f32le", "-"]);
  const frames = pitchTrack(new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4));
  const voicedMs = frames.filter((fr) => fr.hz !== null).length * 10;
  (voicedMs >= MIN_VOICED_MS ? keep : dropped).push(f.slice(4, -4));
}

fs.writeFileSync(path.join(import.meta.dirname, "..", "content", "quiz-syllables.json"), JSON.stringify(keep) + "\n");
console.log(`kept ${keep.length}, left out ${dropped.length} clipped: ${dropped.join(" ")}`);
