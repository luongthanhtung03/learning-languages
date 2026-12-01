import { lessonList } from "@/lib/plan-store";

export async function GET() {
  return Response.json({ lessons: lessonList() });
}
