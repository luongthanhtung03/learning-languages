import { fetchEpisodeDetail, fetchEpisodeList } from "./bbc";
import { getCachedDetail, getEpisodeRows, getEpisodeSummary, listFetchedAt, saveDetail, saveEpisodeList } from "../db";
import type { EpisodeDetail } from "../types";
import { feedDetail, refreshFeeds } from "./feeds";
import { isFeedEpisode } from "./sources";

const LIST_TTL_MS = 12 * 60 * 60 * 1000; // new episodes come out weekly; refresh twice a day

export async function listEpisodes(refresh = false) {
  await refreshFeeds(refresh); // podcast sources for the other levels; failures keep the cached list
  const fetchedAt = listFetchedAt();
  const stale = !fetchedAt || Date.now() - Date.parse(fetchedAt) > LIST_TTL_MS;
  let warning: string | null = null;
  if (refresh || stale) {
    try {
      saveEpisodeList(await fetchEpisodeList());
    } catch (e) {
      // offline or BBC down: keep the cached list and the podcast levels, just say so
      warning = `BBC 6 Minute English: ${(e as Error).message}`;
    }
  }
  return { episodes: getEpisodeRows(), fetchedAt: listFetchedAt(), warning };
}

export async function getEpisode(id: string, refresh = false): Promise<EpisodeDetail> {
  if (!refresh) {
    const cached = getCachedDetail(id);
    if (cached) return cached;
  }
  if (isFeedEpisode(id)) {
    // no page to scrape: the transcript comes from Whisper (see align.ts)
    const summary = getEpisodeSummary(id);
    if (!summary) throw new Error(`Episode ${id} not found`);
    const cached = getCachedDetail(id);
    const detail = { ...feedDetail(summary), ...(cached ? { sentences: cached.sentences, turns: cached.turns } : {}) };
    saveDetail(detail);
    return detail;
  }
  let summary = getEpisodeSummary(id);
  if (!summary) {
    await listEpisodes(true);
    summary = getEpisodeSummary(id);
  }
  if (!summary) throw new Error(`Episode ${id} not found`);
  const detail = await fetchEpisodeDetail(summary);
  saveDetail(detail);
  return detail;
}
