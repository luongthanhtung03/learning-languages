import fs from "node:fs";
import path from "node:path";
import { NATIVE_DIR, saveQuizAnswer } from "@/lib/db";
import QUIZ_SYLLABLES from "@/content/quiz-syllables.json";

const SYLLABLE = /^([a-z]+)([1-4])$/;

/** The syllables the quiz picks from (as "ma3"): every clear native syllable, built by scripts/build-quiz-list.ts. */
export async function GET() {
  const hasAudio = fs.existsSync(path.join(NATIVE_DIR, "syllabs"));
  return Response.json({ syllables: hasAudio ? QUIZ_SYLLABLES : [] });
}

/** Save one answer: { syllable: "ma3", answer: 1–4 }. The real tone is read from the syllable. */
export async function POST(request: Request) {
  const { syllable, answer } = (await request.json().catch(() => ({}))) as { syllable?: string; answer?: number };
  const m = typeof syllable === "string" ? syllable.match(SYLLABLE) : null;
  if (!m || ![1, 2, 3, 4].includes(Number(answer))) return Response.json({ error: "Bad answer" }, { status: 400 });
  saveQuizAnswer(m[0], Number(m[2]), Number(answer));
  return Response.json({ ok: true });
}
