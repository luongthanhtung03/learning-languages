# Mandarin tone trainer

A local web app for Phase 0 of [chinese-self-study-plan.md](../../chinese-self-study-plan.md): sound only. Hear a native speaker, record yourself, and see **your pitch line next to the native line**. Plus an ear quiz: hear a syllable, name its tone.

It draws, it doesn't grade. You rate yourself *good* / *again*. Plan and decisions: [mandarin-app-plan.md](../../mandarin-app-plan.md).

## Setup

Requires **Node 22.6+** (built-in `node:sqlite`, and scripts run `.ts` directly) and **ffmpeg** (only for the scripts).

```bash
cd apps/mandarin
npm install

# native audio (~120 MB, real speakers, CC-BY-SA): only the 64k syllables + HSK words
git clone --depth 1 --filter=blob:none --sparse https://github.com/hugolpz/audio-cmn.git data/audio-cmn
git -C data/audio-cmn sparse-checkout set 64k/syllabs 64k/hsk

npm run check:drills   # every drill has its audio
npm run dev            # http://localhost:3001 (the English app uses 3000)
```

`data/` (audio, recordings, `app.db`) is not committed.

## Pages

| Page | What |
|---|---|
| `/` | Drill groups: the 4 tones · z/zh/j · -n/-ng and ü · 20 tone pairs · tone changes (sandhi) |
| `/practice/<group>` | ▶ native (**N**) → record (**Space**, stops by itself after 4 s) → both lines on one chart → ▶ yours (**Y**) → rate **G**ood / **A**gain (good moves to the next drill) · **← →** |
| `/quiz` | 20 random syllables (5 per tone). Keys **1–4** answer, **R** replay, **Enter** next. Target: 9 out of 10 |
| `/progress` | Quiz score per tone (last 100, all time, per day), recordings per drill group, your recent recordings |

## How the lines work

1. **Pitch** every 10 ms with **YIN** (`lib/pitch.ts`): compare the sound wave with a shifted copy of itself; the shift where they match is one vibration, pitch = 1 / that time.
2. **Clean-up:** octave errors folded back, jumps of > 4 semitones in 10 ms removed (a voice can't do that), blips under 50 ms dropped, a 5-frame median filter.
3. **Shape:** from the first to the last voiced moment, gaps filled, stretched to 40 points, in **semitones around the speaker's normal voice**. So a male and a female voice are compared by shape, not by height.
   - Native speakers' normal voice: measured once (252 Hz syllables, 257 Hz words, `lib/drills.ts`).
   - Yours: the median of your last 40 recordings. Until you have 5, your line's height is a guess (its shape is still right).
4. Time is stretched, so in two-syllable words the syllables may not line up exactly if your rhythm differs. Compare the shape of each half.

## Checks

| Command | What it proves |
|---|---|
| `npm run test:pitch` | The engine names the tone of all ~1,660 native syllables (file names give the answer). Must be ≥ 90% on the files not used to tune it (now 93.9%). Also checks every drill's native line is usable |
| `npm run check:drills` | Every drill item has its audio file |
| `npm run build:quiz` | Rebuilds `content/quiz-syllables.json`: leaves out 31 clipped recordings (< 100 ms of voice) |
| `npm run lint` · `npx tsc --noEmit` · `npm run build` | Lint, types, build |

There are no automatic tests for the pages; they were checked by hand in Chrome (with a fake microphone for the recording path).

## Known limits

- All native lines come from **one speaker per set** (Chen Wang: syllables, Yue Tan: words). The tone-guess rules were tuned on Chen Wang.
- **Neutral tone** (谢谢 xièxie) has no fixed shape: look, don't judge.
- The audio has no 不 + T1/T2/T3 words (不吃, 不来), so the 不 drill only shows bú before T4.
- Drill ids are `<group>/<position>`: **only append** new items to a group, or old recordings point at the wrong drill.

Native audio: [audio-cmn](https://github.com/hugolpz/audio-cmn), CC-BY-SA (syllables: Chen Wang, words: Yue Tan).
