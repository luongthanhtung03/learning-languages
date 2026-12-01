import fs from "node:fs";
import path from "node:path";
import { SHADOW_DIR, lessonSentences, saveShadow } from "@/lib/lesson-audio";
import { lessonById } from "@/lib/lesson-list";

/** Save your recording of one sentence (multipart: idx, audio). Returns the new recording's id. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const form = await request.formData();
  const rawIdx = form.get("idx");
  const idx = rawIdx === null || rawIdx === "" ? NaN : Number(rawIdx);
  const audio = form.get("audio");
  if (!lessonById(id) || !Number.isInteger(idx) || !lessonSentences(id).some((s) => s.idx === idx) || !(audio instanceof Blob) || audio.size === 0)
    return Response.json({ error: "Bad upload" }, { status: 400 });
  if (audio.size > 10 * 1024 * 1024) return Response.json({ error: "Recording too large" }, { status: 413 });

  fs.mkdirSync(SHADOW_DIR, { recursive: true });
  const ext = audio.type.includes("mp4") ? "m4a" : audio.type.includes("ogg") ? "ogg" : "webm";
  const file = `${id}-s${idx}-${Date.now()}.${ext}`;
  fs.writeFileSync(path.join(SHADOW_DIR, file), Buffer.from(await audio.arrayBuffer()));
  return Response.json({ id: saveShadow(id, idx, file) });
}
