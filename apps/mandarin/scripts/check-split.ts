// Measures the sentence splitter on the sample dialogue, whose real text is known (content/sample/lesson.json).
// Run: npm run check:split   (makes the sample audio first if it's missing: npm run sample:lesson)
import fs from "node:fs";
import path from "node:path";
import sample from "../content/sample/lesson.json" with { type: "json" };
import { splitAudio } from "../lib/whisper-split.ts";

const MAX_CHAR_ERRORS = 0.05; // ≤ 5% of characters wrong; a name or two is expected

const audio = path.join(process.env.APP_DATA_DIR ?? path.join(import.meta.dirname, "..", "data"), "books", "sample", "sample.mp3");
if (!fs.existsSync(audio)) {
  console.error("✗ no sample audio: run npm run sample:lesson first");
  process.exit(1);
}

const chars = (s: string) => [...s.replace(/[\s，。？！,.?!、：；:;“”"]/g, "")];
/** Edit distance between two lists of characters (insertions, deletions, substitutions). */
function distance(a: string[], b: string[]) {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

const got = await splitAudio(audio, (p) => console.log(`  ${p.stage} · ${p.elapsed}s`));
const want = sample.lines.map((l) => l.text);
const truth = want.flatMap(chars);
const heard = got.flatMap((s) => chars(s.text));
const errors = distance(truth, heard);
const rate = errors / truth.length;

console.log(`\nsentences: ${got.length} (dialogue has ${want.length} lines)`);
got.forEach((s, i) => {
  const ok = want[i] && chars(want[i]).join("") === chars(s.text).join("");
  console.log(`  ${ok ? "✓" : "✗"} ${s.start.toFixed(2).padStart(6)}-${s.end.toFixed(2).padEnd(6)} ${s.text}${ok || !want[i] ? "" : `   (real: ${want[i]})`}`);
});
console.log(`characters wrong: ${errors}/${truth.length} = ${(rate * 100).toFixed(1)}% (limit ${MAX_CHAR_ERRORS * 100}%)`);

const overlaps = got.some((s, i) => i && s.start < got[i - 1].end);
if (overlaps) console.log("✗ sentences overlap in time");
if (got.length !== want.length || rate > MAX_CHAR_ERRORS || overlaps) process.exit(1);
console.log("split: ok");
