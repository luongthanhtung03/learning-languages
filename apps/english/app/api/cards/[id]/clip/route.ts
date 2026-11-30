import { getAlignment } from "@/lib/db";
import { getCard } from "@/lib/flashcards/store";
import { getEpisode } from "@/lib/listening/episodes";
import { isFeedEpisode } from "@/lib/listening/sources";

type Ctx = { params: Promise<{ id: string }> };

/** Where an episode card's example sentence is in the episode audio, so the card can play it. */
export async function GET(_: Request, { params }: Ctx) {
  const card = getCard(Number((await params).id));
  if (!card || card.source !== "episode" || !card.example) return Response.json({ clip: null });
  try {
    const ep = await getEpisode(card.source_id);
    const sentence = ep.sentences.find((s) => s.text === card.example);
    const t = sentence ? getAlignment(ep.id)?.sentences.find((x) => x.idx === sentence.idx) : null;
    if (!ep.mp3 || !t) return Response.json({ clip: null });
    const src = isFeedEpisode(ep.id) ? `/api/episodes/${ep.id}/audio` : ep.mp3; // podcasts: the copy Whisper timed
    return Response.json({ clip: { src, start: t.start, end: t.end } });
  } catch {
    return Response.json({ clip: null }); // offline or episode gone: the card still works without audio
  }
}
