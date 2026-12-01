// Splits a lesson's imported audio into sentences with Whisper and saves them.
// Run: npm run split:lesson -- <lesson id> [--replace]
// --replace re-splits a lesson that already has sentences (your text fixes for it are lost).
import lessons from "../content/lessons.json" with { type: "json" };
import { lessonAudio, lessonAudioPath, lessonShadows, lessonSentences, saveSentences } from "../lib/lesson-audio.ts";
import { splitAudio } from "../lib/whisper-split.ts";

const args = process.argv.slice(2);
const replace = args.includes("--replace");
const [lessonId] = args.filter((a) => a !== "--replace");

function fail(msg: string): never {
  console.error(`✗ ${msg}`);
  process.exit(1);
}

if (!lessonId) fail("usage: npm run split:lesson -- <lesson id> [--replace]");
const lesson = lessons.lessons.find((l) => l.id === lessonId) ?? fail(`no lesson "${lessonId}"`);
const audio = lessonAudio(lessonId) ?? fail(`${lesson.title} has no audio yet: npm run import:lesson -- ${lessonId} <file>`);
const existing = lessonSentences(lessonId);
if (existing.length && !replace) {
  const fixed = existing.filter((s) => s.text !== s.whisperText).length;
  const takes = lessonShadows(lessonId).reduce((n, s) => n + s.takes, 0);
  fail(
    `${lesson.title} already has ${existing.length} sentences${fixed ? ` (${fixed} with your fixes)` : ""}${takes ? ` and ${takes} S4 recordings` : ""}. ` +
      `Add --replace to split again (${[fixed && "your fixes", takes && "the recordings"].filter(Boolean).join(" and ") || "nothing"} will be lost).`,
  );
}

console.log(`Splitting ${lesson.title}: ${audio.original} (${audio.duration.toFixed(0)} s)…`);
const sentences = await splitAudio(lessonAudioPath(lessonId, audio.file), (p) =>
  console.log(`  ${p.stage}${p.sentences !== undefined ? `: ${p.sentences} sentences` : ""} · ${p.elapsed}s`),
).catch((e: Error) => fail(e.message));
if (!sentences.length) fail("Whisper found no speech in this audio");
const dropped = saveSentences(lessonId, sentences);
console.log(`✓ ${sentences.length} sentences saved${dropped ? `, ${dropped} old S4 recordings removed` : ""}. Fix any wrong text on the lesson page.`);
for (const s of sentences) console.log(`  ${s.start.toFixed(1).padStart(6)}  ${s.text}`);
