// Makes data/books/sample/sample.mp3: the dialogue in content/sample/lesson.json read by two macOS voices,
// with 0.8 s of silence between lines. Only for building and testing the lesson-audio tools (not study material).
// Run: npm run sample:lesson   (macOS only: needs `say` and ffmpeg)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sample from "../content/sample/lesson.json" with { type: "json" };

const root = path.join(import.meta.dirname, "..");
const outDir = path.join(process.env.APP_DATA_DIR ?? path.join(root, "data"), "books", "sample");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sample-lesson-"));

const parts: string[] = [];
sample.lines.forEach((line, i) => {
  const aiff = path.join(tmp, `${i}.aiff`);
  execFileSync("say", ["-v", line.voice, "-o", aiff, line.text]);
  // every piece in the same format (24 kHz mono PCM), or the concat step breaks the timing
  const wav = path.join(tmp, `${i}.wav`);
  execFileSync("ffmpeg", ["-v", "error", "-i", aiff, "-ar", "24000", "-ac", "1", "-c:a", "pcm_s16le", wav]);
  parts.push(wav);
  console.log(`  line ${i + 1}/${sample.lines.length}: ${line.text}`);
});

// silence + lines → one mono 24 kHz mp3
const silence = path.join(tmp, "gap.wav");
execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono", "-t", "0.8", "-c:a", "pcm_s16le", silence]);
const list = path.join(tmp, "list.txt");
fs.writeFileSync(list, [silence, ...parts.flatMap((p) => [p, silence])].map((p) => `file '${p}'`).join("\n"));
fs.mkdirSync(outDir, { recursive: true });
const out = path.join(outDir, "sample.mp3");
execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", list, "-ar", "24000", "-ac", "1", "-c:a", "libmp3lame", "-q:a", "4", out]);
fs.rmSync(tmp, { recursive: true, force: true });

const seconds = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", out]).toString());
console.log(`wrote ${path.relative(root, out)} (${seconds.toFixed(1)} s)`);
