import { addUnknownWord, listUnknownWords, removeUnknownWord } from "@/lib/db";

type Ctx = { params: Promise<{ id: string }> };
type Body = { sentenceIdx: number; term: string; definition?: string | null };

const MAX = 200;
const valid = (b: Partial<Body>) => Number.isInteger(b.sentenceIdx) && typeof b.term === "string" && !!b.term.trim() && b.term.length <= MAX;

export async function GET(_: Request, { params }: Ctx) {
  const { id } = await params;
  return Response.json({ words: listUnknownWords(id) });
}

/** Mark a word or phrase you didn't know, in the sentence where you heard it. */
export async function POST(request: Request, { params }: Ctx) {
  const { id } = await params;
  const body = (await request.json().catch(() => ({}))) as Partial<Body>;
  if (!valid(body)) return Response.json({ error: "sentenceIdx and term are required" }, { status: 400 });
  const definition = typeof body.definition === "string" ? body.definition.trim().slice(0, 500) || null : null;
  addUnknownWord(id, body.sentenceIdx!, body.term!.trim(), definition);
  return Response.json({ words: listUnknownWords(id) });
}

export async function DELETE(request: Request, { params }: Ctx) {
  const { id } = await params;
  const body = (await request.json().catch(() => ({}))) as Partial<Body>;
  if (!valid(body)) return Response.json({ error: "sentenceIdx and term are required" }, { status: 400 });
  removeUnknownWord(id, body.sentenceIdx!, body.term!);
  return Response.json({ words: listUnknownWords(id) });
}
