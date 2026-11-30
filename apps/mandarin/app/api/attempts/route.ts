import fs from "node:fs";
import path from "node:path";
import { RECORDINGS_DIR, createAttempt, recentAttempts, yourVoiceHz } from "@/lib/db";
import { drillById } from "@/lib/drills";

/** Your recent recordings, newest first. ?drill=<id> for one drill, ?limit=<n> (max 200). */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const limit = Math.max(1, Math.min(200, Math.floor(Number(url.searchParams.get("limit"))) || 30));
  return Response.json({ attempts: recentAttempts(limit, url.searchParams.get("drill") ?? undefined), voiceHz: yourVoiceHz() });
}

/** Save one recording (multipart: drillId, audio, medianHz, shape as JSON). Returns it plus your updated normal voice. */
export async function POST(request: Request) {
  const form = await request.formData();
  const drill = drillById(String(form.get("drillId") ?? ""));
  const audio = form.get("audio");
  if (!drill || !(audio instanceof Blob) || audio.size === 0) return Response.json({ error: "Bad upload" }, { status: 400 });

  const medianHz = Number(form.get("medianHz"));
  let shape: number[] | null = null;
  try {
    const parsed = JSON.parse(String(form.get("shape") ?? "null"));
    if (Array.isArray(parsed) && parsed.length <= 200 && parsed.every((v) => typeof v === "number" && Number.isFinite(v))) shape = parsed;
  } catch {}

  fs.mkdirSync(RECORDINGS_DIR, { recursive: true });
  const ext = audio.type.includes("mp4") ? "m4a" : audio.type.includes("ogg") ? "ogg" : "webm";
  const file = `${drill.id.replace("/", "-")}-${Date.now()}.${ext}`;
  fs.writeFileSync(path.join(RECORDINGS_DIR, file), Buffer.from(await audio.arrayBuffer()));

  const attempt = createAttempt({
    drillId: drill.id,
    groupId: drill.id.split("/")[0],
    file,
    medianHz: Number.isFinite(medianHz) && medianHz > 0 ? medianHz : null,
    shape,
  });
  return Response.json({ attempt, voiceHz: yourVoiceHz() });
}
