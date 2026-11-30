import { listUnknownWords } from "@/lib/db";
import { getEpisode } from "@/lib/listening/episodes";
import { termRegex } from "@/lib/listening/vocab";
import { addCards, cardsFor, deckOverview } from "@/lib/flashcards/store";
import { getSession } from "@/lib/speaking/store";
import { findTopic, loadTopics } from "@/lib/speaking/topics";

export async function GET(request: Request) {
  const episode = new URL(request.url).searchParams.get("episode");
  if (episode) return Response.json({ terms: cardsFor("episode", episode) });
  return Response.json(deckOverview());
}

const DEFINITION = /\b(means?|meaning|(talk|talking|learning) about|is (an? )?(informal |formal )?way (to|of)|we use|describes?|refers to|if (something|someone|you|a person)|someone who is|is used to (say|describe))\b/i;

type Body =
  | { episodeId: string; terms: string[] }
  | { sessionId: number; card?: { term: string; definition?: string; example?: string } };

/** Create cards from a finished episode (the words you kept), a finished topic (your study phrases), or one pack line (a better way to say it). */
export async function POST(request: Request) {
  const body = (await request.json()) as Body;

  if ("episodeId" in body) {
    const ep = await getEpisode(body.episodeId);
    const keep = new Set(body.terms);
    // words you marked: the definition you chose and the exact sentence you heard
    const mine = listUnknownWords(ep.id).filter((w) => keep.has(w.term));
    const mineTerms = new Set(mine.map((w) => w.term.toLowerCase()));
    addCards(
      mine.map((w) => ({
        kind: "word" as const,
        term: w.term,
        definition: w.definition,
        example: ep.sentences.find((s) => s.idx === w.sentence_idx)?.text ?? null,
        source: "episode" as const,
        source_id: ep.id,
        source_title: ep.title,
      })),
    );
    addCards(
      ep.vocab
        .filter((v) => keep.has(v.term) && !mineTerms.has(v.term.toLowerCase()))
        .map((v) => {
          const re = termRegex(v.term);
          const hits = re ? ep.sentences.filter((s) => re.test(s.text)) : [];
          // prefer a real use of the word over the presenters explaining it
          const words = (t: string) => t.split(/\s+/).length;
          const usable = hits.filter((s) => words(s.text) >= 5 && words(s.text) <= 30);
          const example = usable.find((s) => !DEFINITION.test(s.text)) ?? usable[0] ?? hits.sort((a, b) => words(a.text) - words(b.text))[0];
          return {
            kind: "word" as const,
            term: v.term,
            definition: v.definition,
            example: example?.text ?? null,
            source: "episode" as const,
            source_id: ep.id,
            source_title: ep.title,
          };
        }),
    );
    return Response.json({ terms: cardsFor("episode", ep.id) });
  }

  const session = getSession(body.sessionId);
  if (!session) return Response.json({ error: "Session not found" }, { status: 404 });
  const topic = findTopic(loadTopics(), session.topic_no);
  const source_title = topic?.text ?? `Topic ${session.topic_no}`;
  if (body.card?.term?.trim()) {
    const { term, definition, example } = body.card;
    addCards([{ kind: "phrase", term: term.trim(), definition: definition?.trim() || null, example: example?.trim() || null, source: "topic", source_id: String(session.id), source_title }]);
    return Response.json({ terms: cardsFor("topic", String(session.id)) });
  }
  const example = session.notes.targetSentence?.trim() || null;
  const phrases = (session.notes.phrases ?? "")
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, "").replace(/[…]+$|\.{3}$/, "").trim())
    .filter((l) => l.length >= 2)
    .slice(0, 5);
  addCards(
    phrases.map((p) => ({
      kind: "phrase" as const,
      term: p,
      definition: null,
      example: example && example.toLowerCase().includes(p.toLowerCase()) ? example : null,
      source: "topic" as const,
      source_id: String(session.id),
      source_title,
    })),
  );
  return Response.json({ terms: cardsFor("topic", String(session.id)) });
}
