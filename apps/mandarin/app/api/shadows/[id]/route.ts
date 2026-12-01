import { getShadow, setShadowNote } from "@/lib/lesson-audio";

/** { note }: the single worst thing you noticed in this recording. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const { note } = (await request.json().catch(() => ({}))) as { note?: unknown };
  if (!getShadow(id) || typeof note !== "string") return Response.json({ error: "Bad request" }, { status: 400 });
  setShadowNote(id, note);
  return Response.json({ ok: true });
}
