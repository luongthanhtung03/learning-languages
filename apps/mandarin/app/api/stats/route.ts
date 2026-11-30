import { groupStats, quizStats, yourVoiceHz } from "@/lib/db";

/** Everything the home and progress pages show. */
export async function GET() {
  return Response.json({ groups: groupStats(), quiz: quizStats(), voiceHz: yourVoiceHz() });
}
