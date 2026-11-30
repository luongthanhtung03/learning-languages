# Mandarin app — plan (v1: tone trainer)

**Status (2026-11-30): v1 built, steps 0–5 done** — see [apps/mandarin/README.md](apps/mandarin/README.md). Not yet tried with a real voice.

For Phase 0 of [chinese-self-study-plan.md](chinese-self-study-plan.md). Build only what Nhai HSK and the notebook don't do: **tone feedback**.

## What v1 does

1. **Practice loop:** ▶ native audio → 🎙 record yourself → your pitch line drawn on top of the native line → rate yourself *good* / *again* → saved.
2. **Ear quiz:** a random syllable plays, you pick tone 1–4. Score per tone. Target from the plan: 9/10.
3. **Drill list** (from Phase 0 of the study plan):
   - the 4 tones on one syllable (wū wú wǔ wù, yī…, bāo…, yīng…)
   - z/c/s vs zh/ch/sh vs j/q/x · -n vs -ng · ü
   - the 20 tone-pair words (中国, 老师, 电话, 谢谢 …)
   - sandhi: 你好 (3+3 → 2+3), 不 before tone 4

**Out of v1:** automatic tone score, Whisper, Msutong lesson tracker, S4 shadowing with book audio. Later versions.

## Native audio (option B: real people)

| Source | What | License | Use |
|---|---|---|---|
| **audio-cmn** — github.com/hugolpz/audio-cmn | All 1,707 syllables with tone (`cmn-zi4.mp3`, speaker Chen Wang) + ~5,600 old-HSK words (`cmn-你好.mp3`, speaker Yue Tan). MP3 | CC-BY-SA (version not stated) | **Main source.** Words give real tone pairs and sandhi |
| **Tone Perfect** — tone.lib.msu.edu (Michigan State Univ.) | 410 syllables × 4 tones × **6 speakers** (3 female, 3 male) | **Unknown** — site blocked automated access | Later: ear quiz with many voices. Open it in a browser first and read the license |

Not usable: Skritter recordings (in-app only, no download, no license).

Rules:
- Audio goes in `apps/mandarin/data/audio-cmn/` and is **not committed** (same as the English app).
- Show the credit (CC-BY-SA: Chen Wang, Yue Tan, audio-cmn) on an About line in the app.
- Check first: are all 20 tone-pair words in audio-cmn's HSK list? If some are missing, pick other words with the same tone pair.
  - Done: 你好 → 可以/水果/手表/洗澡 (same 3+3 sandhi), 中国 → 欢迎 (1+2). No 不 + T1/T2/T3 words exist (不吃, 不来), so the 不 drill only covers bú before T4.
  - Two native syllable sets had bad lines (mà rises then falls, shù is clipped to 40 ms of voice): replaced ma → wu, shu → ying. `npm run test:pitch` now checks every drill's native line.

## Steps — check in after each one

| # | Step | Done when |
|---|---|---|
| 0 | Download audio-cmn syllables (64k) + HSK words into `data/audio/`. Write `content/drills.json` (drill list → file names) | A script lists every drill item with its file; nothing missing |
| 1 | Create `apps/mandarin`: copy the base of `apps/english` (Next.js, `node:sqlite`, focus mode, recorder, dark UI). No new dependencies | `npm run dev` works; record + play back works |
| 2 | Pitch engine `lib/pitch.ts`: YIN pitch detection (~60 lines, written by hand) → trim silence → convert Hz to semitones around the speaker's own median → resample to a fixed length | **Automatic test** on the native files: tone 1 flat, 2 rising, 3 low/dipping, 4 falling, ≥ 90% correct |
| 3 | Practice page: drill list, play, record, two lines on one chart, good/again saved in SQLite | One full drill session works end to end |
| 4 | Ear quiz page | 20-question quiz, score saved per tone |
| 5 | Progress page: quiz score per tone over time + saved recordings | Data shows up after a session |

## Key decisions (why)

- **Compare the shape, not the height.** A male voice and a female voice sit at different pitches. Semitones relative to your own median voice make them comparable.
- **YIN by hand, no package.** Small, well known, and no new dependency to trust.
- **Separate app, copied base.** Mixing two languages in one app makes both harder to change.
- **Human audio over Mac TTS.** Computer voices flatten tone pairs and sandhi; that's exactly what Phase 0 trains.

## What changed while building

- **YIN threshold 0.3**, not the usual 0.15: at 0.15 the engine lost the quiet end of T4 and the creaky bottom of T3 (the risk below). Result: 93.9% on files not used for tuning.
- **Your normal voice** comes only from tone-balanced groups (4 tones, tone pairs): the z/zh/j group is all T1 and would make "normal" too high (found by the reviewer).
- **Ear quiz** skips 31 clipped native recordings (< 100 ms of voice), via `npm run build:quiz`.

## Risks / unknowns

- Pitch detection is weak on whispery or very short sounds and on tone 3 (it often goes creaky). Step 2's test will show how bad it is.
- Neutral tone (谢谢 xièxie) has no fixed shape — show the line, don't judge it.
- audio-cmn uses the **old** HSK 2000 word list. Fine for tone drills; don't use it as your HSK 3.0 word list (that's Nhai HSK's job).
- Don't let building the app delay Phase 0. Phone voice recorder works until the app is ready.
