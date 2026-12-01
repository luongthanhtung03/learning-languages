import fs from "node:fs";
import { Readable } from "node:stream";

/**
 * Streams a file, with Range support ("bytes=start-end", "bytes=start-", "bytes=-suffix").
 * Seeking in an <audio> element (playing one sentence from the middle) needs 206 responses; streaming
 * means a big file is never read into memory at once.
 */
export function serveFile(request: Request, file: string, contentType: string, cache = "private, max-age=3600"): Response {
  const size = fs.statSync(file).size;
  if (size === 0) return new Response(null, { headers: { "Content-Type": contentType, "Content-Length": "0" } });
  const headers: Record<string, string> = { "Content-Type": contentType, "Accept-Ranges": "bytes", "Cache-Control": cache };
  const stream = (start: number, end: number) => Readable.toWeb(fs.createReadStream(file, { start, end })) as ReadableStream;

  const range = request.headers.get("range")?.match(/^bytes=(\d*)-(\d*)$/);
  if (!range || (!range[1] && !range[2])) return new Response(stream(0, Math.max(0, size - 1)), { headers: { ...headers, "Content-Length": String(size) } });

  let start = range[1] ? Number(range[1]) : size - Number(range[2]);
  let end = range[1] && range[2] ? Number(range[2]) : size - 1;
  start = Math.max(0, start);
  end = Math.min(size - 1, end);
  if (!(start <= end)) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  return new Response(stream(start, end), {
    status: 206,
    headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) },
  });
}
