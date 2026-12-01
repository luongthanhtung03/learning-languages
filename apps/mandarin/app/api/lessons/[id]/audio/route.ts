import fs from "node:fs";
import path from "node:path";
import { AUDIO_TYPES, lessonAudio, lessonAudioPath } from "@/lib/lesson-audio";

/**
 * The lesson's dialogue audio. Supports Range requests ("bytes=start-end"): the browser needs them to
 * jump to a point in the file, which playing one sentence from the middle of a dialogue depends on.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const audio = lessonAudio(id);
  const file = audio && lessonAudioPath(id, audio.file);
  if (!file || !fs.existsSync(file)) return new Response("Not found", { status: 404 });

  const size = fs.statSync(file).size;
  const headers = {
    "Content-Type": AUDIO_TYPES[path.extname(file).toLowerCase()] ?? "application/octet-stream",
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=3600",
  };
  const range = request.headers.get("range")?.match(/^bytes=(\d*)-(\d*)$/);
  if (!range) return new Response(fs.readFileSync(file), { headers: { ...headers, "Content-Length": String(size) } });

  // "bytes=100-" (from 100 to the end), "bytes=100-199", or "bytes=-500" (the last 500 bytes)
  let start = range[1] ? Number(range[1]) : size - Number(range[2]);
  let end = range[1] && range[2] ? Number(range[2]) : size - 1;
  start = Math.max(0, start);
  end = Math.min(size - 1, end);
  if (!(start <= end)) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });

  const fd = fs.openSync(file, "r");
  const chunk = Buffer.alloc(end - start + 1);
  fs.readSync(fd, chunk, 0, chunk.length, start);
  fs.closeSync(fd);
  return new Response(chunk, {
    status: 206,
    headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(chunk.length) },
  });
}
