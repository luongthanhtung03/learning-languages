import { startDate } from "@/lib/plan-store";
import { addStudyTime, getStudyTime } from "@/lib/study-time";

export async function GET() {
  return Response.json(getStudyTime(startDate()));
}

/** { seconds } studied since the last beat. Sent as text by navigator.sendBeacon when a page closes. */
export async function POST(request: Request) {
  let seconds: unknown;
  try {
    seconds = (JSON.parse(await request.text()) as { seconds?: unknown }).seconds;
  } catch {}
  if (typeof seconds !== "number" || !Number.isFinite(seconds)) return Response.json({ error: "Bad request" }, { status: 400 });
  addStudyTime(seconds);
  return Response.json({ ok: true });
}
