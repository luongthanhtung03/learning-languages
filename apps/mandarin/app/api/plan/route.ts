import { setItemDone, setStartDate, setTired, todayPlan } from "@/lib/plan-store";

export async function GET() {
  return Response.json(todayPlan());
}

/**
 * Change today's plan. Body is one of:
 *   { action: "done", key, done: boolean, day? } tick an item off (day = the plan's date, refused after midnight)
 *   { action: "tired", tired: boolean }      tired day: Block A only
 *   { action: "start", date: "YYYY-MM-DD" }  your Phase 0 start date
 * Returns the new plan.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { action?: string; key?: unknown; done?: unknown; tired?: unknown; date?: unknown; day?: unknown };
  try {
    if (body.action === "done" && typeof body.key === "string") setItemDone(body.key, body.done !== false, typeof body.day === "string" ? body.day : undefined);
    else if (body.action === "tired") setTired(body.tired === true);
    else if (body.action === "start" && typeof body.date === "string") setStartDate(body.date);
    else return Response.json({ error: "Bad request" }, { status: 400 });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
  return Response.json(todayPlan());
}
