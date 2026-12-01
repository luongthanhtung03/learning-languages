// Imports a lesson's dialogue audio: copies the file to data/books/<lesson id>/ and links it to the lesson.
// Run: npm run import:lesson -- <lesson id> <audio file> [--replace]
//   e.g. npm run import:lesson -- msutong-1-01 ~/Downloads/msutong/bai1-kewen.mp3
// The lesson ids are in content/lessons.json. --replace swaps audio that is already there.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import lessons from "../content/lessons.json" with { type: "json" };
import { AUDIO_TYPES, clearSentences, lessonAudio, lessonAudioPath, saveLessonAudio } from "../lib/lesson-audio.ts";

const args = process.argv.slice(2);
const replace = args.includes("--replace");
const [lessonId, source] = args.filter((a) => a !== "--replace");

function fail(msg: string): never {
  console.error(`✗ ${msg}`);
  process.exit(1);
}

if (!lessonId || !source) fail("usage: npm run import:lesson -- <lesson id> <audio file> [--replace]");
const lesson = lessons.lessons.find((l) => l.id === lessonId);
if (!lesson) fail(`no lesson "${lessonId}". Lessons: ${lessons.lessons.map((l) => l.id).join(", ")}`);

const file = path.resolve(source.replace(/^~(?=\/)/, process.env.HOME ?? "~"));
if (!fs.existsSync(file) || !fs.statSync(file).isFile()) fail(`file not found: ${file}`);
const ext = path.extname(file).toLowerCase();
if (!AUDIO_TYPES[ext]) fail(`not a supported audio file (${Object.keys(AUDIO_TYPES).join(" ")}): ${file}`);

// ffprobe: is it really audio, and how long?
let duration: number;
try {
  const out = execFileSync("ffprobe", ["-v", "error", "-select_streams", "a:0", "-show_entries", "stream=codec_type:format=duration", "-of", "json", file]).toString();
  const info = JSON.parse(out) as { streams?: { codec_type: string }[]; format?: { duration?: string } };
  if (!info.streams?.some((s) => s.codec_type === "audio")) fail("no audio stream in this file");
  duration = Number(info.format?.duration);
  if (!Number.isFinite(duration) || duration <= 0) fail("couldn't read the audio length");
} catch {
  fail(`couldn't read this as audio (is it really an audio file?): ${file}`);
}

const existing = lessonAudio(lessonId);
if (existing && !replace) fail(`${lesson.title} already has audio (${existing.original}). Add --replace to swap it.`);

const dest = lessonAudioPath(lessonId, `dialogue${ext}`);
fs.mkdirSync(path.dirname(dest), { recursive: true });
if (existing) fs.rmSync(lessonAudioPath(lessonId, existing.file), { force: true });
fs.copyFileSync(file, dest);
saveLessonAudio(lessonId, { file: path.basename(dest), original: path.basename(file), duration });
const cleared = existing ? clearSentences(lessonId) : { sentences: 0, recordings: 0 };

const shown = path.relative(process.cwd(), dest);
console.log(`✓ ${lesson.title} (${lessonId}): ${path.basename(file)}, ${duration.toFixed(1)} s → ${shown.startsWith("..") ? dest : shown}`);
if (cleared.sentences) console.log(`  the old ${cleared.sentences} sentences${cleared.recordings ? ` and ${cleared.recordings} S4 recordings` : ""} were removed (they matched the old audio)`);
console.log(`  next: npm run split:lesson -- ${lessonId}`);
