// Dictionary lookup for words you mark while listening. Uses the free public API at dictionaryapi.dev;
// only the word itself is sent. Set DICTIONARY_URL to use another server with the same response shape.
const BASE = process.env.DICTIONARY_URL ?? "https://api.dictionaryapi.dev/api/v2/entries/en";

type Entry = { meanings?: { partOfSpeech?: string; definitions?: { definition?: string; example?: string }[] }[] };

export type Sense = { pos: string; definition: string; example: string | null };

export async function GET(request: Request) {
  const term = new URL(request.url).searchParams.get("term")?.trim().toLowerCase();
  if (!term) return Response.json({ senses: [] });
  try {
    const res = await fetch(`${BASE}/${encodeURIComponent(term)}`, { cache: "no-store", signal: AbortSignal.timeout(6000) });
    if (res.status === 404) return Response.json({ senses: [] }); // phrases and rare words often aren't there
    if (!res.ok) throw new Error(`dictionary returned ${res.status}`);
    const entries = (await res.json()) as Entry[];
    const senses: Sense[] = [];
    for (const e of entries)
      for (const m of e.meanings ?? [])
        for (const d of m.definitions ?? [])
          if (d.definition && senses.length < 6) senses.push({ pos: m.partOfSpeech ?? "", definition: d.definition, example: d.example ?? null });
    return Response.json({ senses });
  } catch (e) {
    return Response.json({ senses: [], error: (e as Error).message });
  }
}
