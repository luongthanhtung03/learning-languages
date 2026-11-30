// Checks content/drills.json: every item has its audio file in data/audio-cmn/64k, and ids are unique.
// Run: npm run check:drills
import fs from "node:fs";
import path from "node:path";

const root = path.join(import.meta.dirname, "..");
const audioDir = path.join(process.env.APP_DATA_DIR ?? path.join(root, "data"), "audio-cmn", "64k");
const { groups } = JSON.parse(fs.readFileSync(path.join(root, "content", "drills.json"), "utf8"));

let items = 0;
const problems = [];
const groupIds = new Set();
for (const g of groups) {
  if (groupIds.has(g.id)) problems.push(`duplicate group id: ${g.id}`);
  groupIds.add(g.id);
  for (const it of g.items) {
    items++;
    if (!fs.existsSync(path.join(audioDir, it.audio))) problems.push(`${g.id}: ${it.text} → missing ${it.audio}`);
    if (!it.tones?.length || it.tones.some((t) => ![0, 1, 2, 3, 4].includes(t))) problems.push(`${g.id}: ${it.text} → bad tones`);
  }
}

console.log(`${groups.length} groups, ${items} items`);
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log("all audio files found");
