import data from "@/content/drills.json";

export type Drill = {
  id: string; // "<group>/<index>", stable as long as items are only appended
  text: string;
  pinyin: string;
  tones: number[]; // tones as said (after sandhi); 0 = neutral
  said?: string;
  audio: string; // path inside audio-cmn/64k
};
export type DrillGroup = { id: string; title: string; note: string; items: Drill[] };

export const CREDIT = data.credit;

export const GROUPS: DrillGroup[] = data.groups.map((g) => ({
  ...g,
  items: g.items.map((it, i) => ({ ...it, id: `${g.id}/${i}` })),
}));

export const groupById = (id: string) => GROUPS.find((g) => g.id === id);
export const drillById = (id: string) => GROUPS.flatMap((g) => g.items).find((d) => d.id === id);

/**
 * Each native speaker's normal voice (median pitch), measured with lib/pitch.ts over their files.
 * Lines are drawn in semitones around this, so "high" and "low" mean the same for every recording.
 * syllabs: Chen Wang, 1,660 syllables · hsk: Yue Tan, 424 two-character words.
 */
export const NATIVE_REF_HZ = { syllabs: 252, hsk: 257 } as const;
export const nativeRefHz = (audio: string) => (audio.startsWith("hsk/") ? NATIVE_REF_HZ.hsk : NATIVE_REF_HZ.syllabs);
export const nativeUrl = (audio: string) => `/api/native/${audio.split("/").map(encodeURIComponent).join("/")}`;
