import { getAttempt, rateAttempt } from "@/lib/db";

/** Rate a recording: { rating: "good" | "again" }. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const { rating } = (await request.json().catch(() => ({}))) as { rating?: string };
  if (!getAttempt(id) || (rating !== "good" && rating !== "again")) return Response.json({ error: "Bad rating" }, { status: 400 });
  rateAttempt(id, rating);
  return Response.json(getAttempt(id));
}
