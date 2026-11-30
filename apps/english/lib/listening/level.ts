import { db, getCachedDetail, wordsChecked } from "../db";
import { getSettings, saveSettings } from "../speaking/store";
import { MAX_LEVEL, sourceAtLevel, sourceIdOf, SOURCES } from "./sources";

/** Move up when the last few episodes at your level were understood well on the first listen, with few unknown words. */
export const LEVEL_RULE = { window: 5, understood: 0.8, unknown: 0.03 };

export function currentLevel() {
  const level = Math.min(Math.max(1, getSettings().listening_level), MAX_LEVEL);
  return { level, source: sourceAtLevel(level) ?? SOURCES[0] };
}

export function setLevel(level: number) {
  saveSettings({ listening_level: Math.min(Math.max(1, Math.round(level)), MAX_LEVEL) });
  return levelProgress();
}

const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

/** How the last episodes at your current level went, and whether it's time for the next one. */
export function levelProgress() {
  const { level, source } = currentLevel();
  const done = (
    db()
      .prepare("SELECT episode_id, first_listen_score FROM episode_status WHERE status = 'done' ORDER BY completed_at DESC")
      .all() as { episode_id: string; first_listen_score: number | null }[]
  )
    .filter((r) => sourceIdOf(r.episode_id) === source.id)
    .slice(0, LEVEL_RULE.window);

  const countUnknown = db().prepare("SELECT COUNT(*) AS n FROM unknown_words WHERE episode_id = ?");
  const shares = done.flatMap((r) => {
    const marked = (countUnknown.get(r.episode_id) as { n: number }).n;
    if (!marked && !wordsChecked(r.episode_id)) return []; // Words step skipped: unknown, not 0%
    const ep = getCachedDetail(r.episode_id);
    const total = ep?.sentences.reduce((n, s) => n + words(s.text), 0) ?? 0;
    return total ? [marked / total] : [];
  });
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const understood = avg(done.flatMap((r) => (r.first_listen_score === null ? [] : [r.first_listen_score])));
  const unknown = avg(shares);
  const ready =
    level < MAX_LEVEL &&
    done.length >= LEVEL_RULE.window &&
    understood !== null && understood >= LEVEL_RULE.understood &&
    shares.length >= LEVEL_RULE.window &&
    unknown !== null && unknown <= LEVEL_RULE.unknown;

  return { level, source, window: done.length, understood, unknown, ready, rule: LEVEL_RULE, ladder: SOURCES };
}

export type LevelProgress = ReturnType<typeof levelProgress>;
