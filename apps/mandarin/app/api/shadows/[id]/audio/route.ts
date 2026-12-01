import fs from "node:fs";
import path from "node:path";
import { SHADOW_DIR, getShadow } from "@/lib/lesson-audio";
import { serveFile } from "@/lib/serve-file";

const TYPES: Record<string, string> = { webm: "audio/webm", ogg: "audio/ogg", m4a: "audio/mp4" };

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const shadow = getShadow(Number((await params).id));
  const file = shadow && path.join(SHADOW_DIR, path.basename(shadow.file));
  if (!file || !fs.existsSync(file)) return new Response("Not found", { status: 404 });
  return serveFile(request, file, TYPES[path.extname(file).slice(1)] ?? "application/octet-stream");
}
