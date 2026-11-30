import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { DATA_DIR, getEpisodeSummary } from "@/lib/db";
import { isFeedEpisode } from "@/lib/listening/sources";
import { download } from "@/lib/whisper";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Podcast audio from the local copy Whisper transcribed. Some hosts stitch different ads into
 * each download, so streaming the remote URL could shift every sentence timing; this copy can't.
 * Supports Range requests so the player can seek.
 */
export async function GET(request: Request, { params }: Ctx) {
  const { id } = await params;
  const summary = /^[a-z0-9]+-[a-z0-9]+$/.test(id) && isFeedEpisode(id) ? getEpisodeSummary(id) : null;
  if (!summary) return new Response("Not found", { status: 404 });
  const file = path.join(DATA_DIR, "audio", `${id}.mp3`);
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await download(summary.path, file);
  } catch (e) {
    return new Response((e as Error).message, { status: 502 });
  }

  const size = fs.statSync(file).size;
  const m = request.headers.get("range")?.match(/bytes=(\d*)-(\d*)/);
  if (!m) return stream(file, 0, size - 1, size, 200);
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (start >= size || start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  return stream(file, start, end, size, 206);
}

function stream(file: string, start: number, end: number, size: number, status: 200 | 206) {
  const body = Readable.toWeb(fs.createReadStream(file, { start, end })) as ReadableStream;
  return new Response(body, {
    status,
    headers: {
      "Content-Type": "audio/mpeg",
      "Content-Length": String(end - start + 1),
      "Accept-Ranges": "bytes",
      "Cache-Control": "private, max-age=3600",
      ...(status === 206 ? { "Content-Range": `bytes ${start}-${end}/${size}` } : {}),
    },
  });
}
