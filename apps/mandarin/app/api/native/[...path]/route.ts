import fs from "node:fs";
import path from "node:path";
import { NATIVE_DIR } from "@/lib/db";

/** Native audio from audio-cmn: /api/native/syllabs/cmn-ma3.mp3 or /api/native/hsk/cmn-老师.mp3. Nothing else is served. */
export async function GET(_: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const parts = (await params).path.map((p) => decodeURIComponent(p));
  const [set, name] = parts;
  if (parts.length !== 2 || (set !== "syllabs" && set !== "hsk") || !/^cmn-[^/\\]+\.mp3$/.test(name) || name.includes(".."))
    return new Response("Not found", { status: 404 });
  const file = path.join(NATIVE_DIR, set, name);
  if (!fs.existsSync(file)) return new Response("Not found", { status: 404 });
  return new Response(fs.readFileSync(file), {
    headers: { "Content-Type": "audio/mpeg", "Cache-Control": "private, max-age=86400" },
  });
}
