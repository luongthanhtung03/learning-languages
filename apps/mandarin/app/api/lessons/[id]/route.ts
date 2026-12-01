import { setSentenceText } from "@/lib/lesson-audio";
import { lessonDetail, setLessonCheck, setLessonNote, setLessonPassed } from "@/lib/plan-store";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const lesson = lessonDetail((await params).id);
  return lesson ? Response.json(lesson) : Response.json({ error: "Not found" }, { status: 404 });
}

/**
 * Body is one of:
 *   { action: "check", key: "s1:listen-3x" | "exit:handwrite", done: boolean }
 *   { action: "pass", passed: boolean }   (passing needs every required exit check)
 *   { action: "sentence", idx, text }     fix a sentence's text ("" = back to what Whisper heard)
 *   { action: "note", key: "s1", text }   your notes for a session
 * Returns the lesson.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const body = (await request.json().catch(() => ({}))) as { action?: string; key?: unknown; done?: unknown; passed?: unknown; idx?: unknown; text?: unknown };
  const note = body as { key?: unknown; text?: unknown };
  try {
    if (body.action === "check" && typeof body.key === "string") setLessonCheck(id, body.key, body.done !== false);
    else if (body.action === "pass") setLessonPassed(id, body.passed !== false);
    else if (body.action === "note" && typeof note.key === "string" && typeof note.text === "string") setLessonNote(id, note.key, note.text);
    else if (body.action === "sentence" && Number.isInteger(body.idx) && typeof body.text === "string") setSentenceText(id, body.idx as number, body.text);
    else return Response.json({ error: "Bad request" }, { status: 400 });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
  return Response.json(lessonDetail(id));
}
