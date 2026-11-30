import { getEpisodeSummary } from "@/lib/db";
import { listRetells, retellJob, saveRetellAudio, startRetellTranscription } from "@/lib/listening/retell";

type Ctx = { params: Promise<{ id: string }> };

const MAX_BYTES = 50 * 1024 * 1024; // a one-minute retelling is well under 2 MB

export async function GET(_: Request, { params }: Ctx) {
  const { id } = await params;
  const retells = listRetells(id);
  const pending = retells.find((r) => r.status === "pending");
  // the job lives in memory: after a server restart, start it again instead of waiting forever
  const job = pending ? (retellJob(pending.id) ?? startRetellTranscription(pending.id)) : null;
  return Response.json({ retells, job });
}

/** Upload a retelling (multipart: duration, audio). Transcription starts right away. */
export async function POST(request: Request, { params }: Ctx) {
  const { id } = await params;
  if (!getEpisodeSummary(id)) return Response.json({ error: "Episode not found" }, { status: 404 });
  const form = await request.formData();
  const audio = form.get("audio");
  if (!(audio instanceof Blob) || audio.size === 0 || audio.size > MAX_BYTES || !/^audio\/(webm|ogg|mp4)/.test(audio.type))
    return Response.json({ error: "Bad upload" }, { status: 400 });
  const duration = Math.min(Math.max(Number(form.get("duration")) || 0, 0), 600);
  const r = saveRetellAudio(id, Buffer.from(await audio.arrayBuffer()), audio.type, duration);
  startRetellTranscription(r.id);
  return Response.json(r);
}
