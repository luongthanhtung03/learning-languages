import fs from "node:fs";
import path from "node:path";
import { AUDIO_TYPES, lessonAudio, lessonAudioPath } from "@/lib/lesson-audio";
import { serveFile } from "@/lib/serve-file";

/** The lesson's dialogue audio, streamed with Range support (needed to play one sentence from the middle). */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const audio = lessonAudio(id);
  const file = audio && lessonAudioPath(id, audio.file);
  if (!file || !fs.existsSync(file)) return new Response("Not found", { status: 404 });
  return serveFile(request, file, AUDIO_TYPES[path.extname(file).toLowerCase()] ?? "application/octet-stream");
}
