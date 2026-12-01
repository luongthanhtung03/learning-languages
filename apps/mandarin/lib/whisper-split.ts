// Runs scripts/split_lesson.py (mlx-whisper) and returns the sentences. Shared by split-lesson.ts and check-split.ts.
// Relative imports only: scripts run this file with plain Node.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export type RawSentence = { start: number; end: number; text: string };

const APP = path.join(import.meta.dirname, "..");
const PYTHON = path.join(APP, ".venv", "bin", "python");
const TIMEOUT_MS = 10 * 60_000; // a lesson dialogue is a few minutes; 10 min without finishing = stuck

/** onProgress gets each progress line ({ stage, elapsed }) as it comes, so a slow run never looks stuck. */
export function splitAudio(audio: string, onProgress: (p: { stage: string; elapsed: number; sentences?: number }) => void): Promise<RawSentence[]> {
  if (!fs.existsSync(PYTHON)) throw new Error("No Python environment: run `python3 -m venv .venv && .venv/bin/python -m pip install -r requirements.txt` in apps/mandarin");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "split-"));
  const out = path.join(tmp, "sentences.json");
  return new Promise<RawSentence[]>((resolve, reject) => {
    const child = spawn(PYTHON, [path.join(APP, "scripts", "split_lesson.py"), audio, out], { stdio: ["ignore", "pipe", "pipe"] });
    let stderr = "";
    let pending = ""; // stdout can split a progress line across chunks: parse whole lines only
    child.on("error", (e) => {
      clearTimeout(timer);
      reject(new Error(`couldn't start Whisper: ${e.message}`));
    });
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`Whisper didn't finish in ${TIMEOUT_MS / 60_000} min: stopped`));
    }, TIMEOUT_MS);
    child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
      const lines = (pending + chunk).split("\n");
      pending = lines.pop() ?? "";
      for (const line of lines.filter(Boolean)) {
        try {
          onProgress(JSON.parse(line));
        } catch {} // not a progress line
      }
    });
    child.stderr.setEncoding("utf8").on("data", (c: string) => (stderr = (stderr + c).slice(-2000)));
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) return reject(new Error(`Whisper failed (exit ${code}): ${stderr.split("\n").filter(Boolean).pop() ?? ""}`));
      try {
        const sentences = (JSON.parse(fs.readFileSync(out, "utf8")) as RawSentence[]).filter((s) => /[\p{L}\p{N}]/u.test(s.text)); // drop punctuation-only "sentences"
        resolve(sentences);
      } catch (e) {
        reject(e as Error);
      }
    });
  }).finally(() => fs.rmSync(tmp, { recursive: true, force: true }));
}
