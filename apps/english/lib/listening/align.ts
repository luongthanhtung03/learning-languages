import fs from "node:fs";
import path from "node:path";
import { DATA_DIR, getAlignment, saveAlignment, saveDetail } from "../db";
import type { Alignment, Sentence, Turn } from "../types";
import { download, enqueue, getJob, runPython, type WhisperJob } from "../whisper";
import { getEpisode } from "./episodes";
import { sourceOf, isFeedEpisode } from "./sources";

const key = (id: string) => `align:${id}`;

export function alignState(id: string): { alignment: Alignment | null; job: WhisperJob | null } {
  return { alignment: getAlignment(id), job: getJob(key(id)) };
}

export function startAlignment(id: string) {
  if (isFeedEpisode(id)) return startIngest(id);
  return enqueue(key(id), async (job) => {
    job.stage = "downloading audio";
    const ep = await getEpisode(id);
    if (!ep.mp3) throw new Error("This episode has no downloadable audio");
    const audioDir = path.join(DATA_DIR, "audio");
    const alignDir = path.join(DATA_DIR, "align");
    fs.mkdirSync(audioDir, { recursive: true });
    fs.mkdirSync(alignDir, { recursive: true });
    const audio = path.join(audioDir, `${id}.mp3`);
    const sentencesFile = path.join(alignDir, `${id}.sentences.json`);
    const out = path.join(alignDir, `${id}.json`);
    await download(ep.mp3, audio);
    fs.writeFileSync(sentencesFile, JSON.stringify(ep.sentences.map((s) => s.text)));

    job.stage = "starting whisper";
    await runPython("align.py", [audio, sentencesFile, out], job);
    saveAlignment(id, JSON.parse(fs.readFileSync(out, "utf-8")) as Alignment);
  });
}

const PARAGRAPH = 5; // feed transcripts have no speakers; group sentences so the transcript reads in paragraphs

/** Feed episodes: Whisper writes the transcript and its timings in one pass (scripts/ingest.py). */
function startIngest(id: string) {
  return enqueue(key(id), async (job) => {
    job.stage = "downloading audio";
    const ep = await getEpisode(id);
    if (!ep.mp3) throw new Error("This episode has no downloadable audio");
    const audioDir = path.join(DATA_DIR, "audio");
    const alignDir = path.join(DATA_DIR, "align");
    fs.mkdirSync(audioDir, { recursive: true });
    fs.mkdirSync(alignDir, { recursive: true });
    const audio = path.join(audioDir, `${id}.mp3`);
    const out = path.join(alignDir, `${id}.json`);
    await download(ep.mp3, audio);

    job.stage = "starting whisper";
    await runPython("ingest.py", [audio, out, String(sourceOf(id)?.maxMinutes ?? "")], job);
    const r = JSON.parse(fs.readFileSync(out, "utf-8")) as { model: string; duration: number; sentences: { idx: number; text: string; start: number; end: number }[] };
    if (!r.sentences.length) throw new Error("Whisper found no speech in this episode");

    const turns: Turn[] = [];
    const sentences: Sentence[] = r.sentences.map((s, i) => {
      const turn = Math.floor(i / PARAGRAPH);
      turns[turn] = { speaker: "", text: `${turns[turn]?.text ?? ""} ${s.text}`.trim() };
      return { idx: s.idx, turn, speaker: "", text: s.text };
    });
    saveDetail({ ...ep, turns, sentences });
    saveAlignment(id, {
      model: r.model,
      duration: r.duration,
      sentences: r.sentences.map((s) => ({ idx: s.idx, start: s.start, end: s.end, matched: 1 })),
    });
  });
}
