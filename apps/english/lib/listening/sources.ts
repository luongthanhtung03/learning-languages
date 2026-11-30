// The listening ladder (content/sources.json). Client-safe: no Node imports.
import ladder from "@/content/sources.json";

export type Source = {
  level: number;
  id: string;
  name: string;
  cefr: string;
  accent: string;
  style: string;
  feeds: string[];
  maxMinutes: number | null;
  note?: string;
};

export const SOURCES: Source[] = (ladder.levels as Source[]).slice().sort((a, b) => a.level - b.level);

export const BBC6 = "bbc6";

/** BBC 6 Minute English ids are the date (YYMMDD); feed episodes are "<source>-<hash>". */
export function sourceIdOf(episodeId: string) {
  return /^\d{6}$/.test(episodeId) ? BBC6 : episodeId.split("-")[0];
}

export const sourceOf = (episodeId: string) => SOURCES.find((s) => s.id === sourceIdOf(episodeId)) ?? null;
export const sourceAtLevel = (level: number) => SOURCES.find((s) => s.level === level) ?? null;
export const isFeedEpisode = (episodeId: string) => sourceIdOf(episodeId) !== BBC6;

export const MAX_LEVEL = Math.max(...SOURCES.map((s) => s.level));
