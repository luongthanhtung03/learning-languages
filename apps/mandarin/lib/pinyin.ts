const MARKS: Record<string, string> = {
  a: "āáǎà",
  e: "ēéěè",
  i: "īíǐì",
  o: "ōóǒò",
  u: "ūúǔù",
  ü: "ǖǘǚǜ",
};

/**
 * "ma3" → "mǎ", "lv4" → "lǜ". The mark goes on a or e if there is one, on the o of "ou",
 * otherwise on the last vowel.
 */
export function marked(numbered: string): string {
  const m = numbered.match(/^([a-z]+)([0-4])$/);
  if (!m) return numbered;
  // v = ü, but after j q x y pinyin writes plain u (ju = jü)
  const syl = m[1].replace(/v/g, "ü").replace(/^([jqxy])ü/, "$1u");
  const tone = Number(m[2]);
  if (tone === 0) return syl;
  let at = syl.search(/[ae]/);
  if (at < 0) at = syl.indexOf("ou");
  if (at < 0) {
    for (let i = syl.length - 1; i >= 0; i--)
      if (MARKS[syl[i]]) {
        at = i;
        break;
      }
  }
  if (at < 0) return syl; // syllables like "hm", "ng"
  return syl.slice(0, at) + MARKS[syl[at]][tone - 1] + syl.slice(at + 1);
}
