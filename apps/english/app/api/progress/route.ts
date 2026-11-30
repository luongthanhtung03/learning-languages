import { getDashboard } from "@/lib/db";
import { levelProgress, setLevel } from "@/lib/listening/level";

export async function GET() {
  return Response.json({ ...getDashboard(), ladder: levelProgress() });
}

/** Move up or down the listening ladder. */
export async function POST(request: Request) {
  const { level } = (await request.json()) as { level: number };
  if (!Number.isFinite(level)) return Response.json({ error: "level is required" }, { status: 400 });
  setLevel(level);
  return Response.json({ ...getDashboard(), ladder: levelProgress() });
}
