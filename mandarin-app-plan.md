# Mandarin app — plan (v1: tone trainer)

**Status:** v1 (tone trainer) built 2026-11-30. v2 (Today + focus + lesson skeleton + study time) built 2026-12-01 — see the end of this file and [apps/mandarin/README.md](apps/mandarin/README.md). Not yet tried with a real voice or the real book.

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

---

# v2 — Today, focus, lesson skeleton (built 2026-12-01)

Goal: one place that says what to do today, by the study plan, before the Msutong book arrives.

| # | Step | Done |
|---|---|---|
| 1 | Plan logic `lib/plan.ts`: start date → phase, day, items (pure; `npm run check:plan`) | ✓ |
| 2 | Today page (home); drills move to `/drills` | ✓ |
| 3 | Focus room (fullscreen, pause on leave, outside items get a timer) | ✓ |
| 4 | Lesson skeleton: placeholder lessons, S1–S6 checklists, exit test, pass → next lesson | ✓ |
| 5 | Study time: active time + running timers, Today vs 2h30, 14-day chart | ✓ |

Decisions:
- **No default start date.** Today asks "When do you start?" until you pick one (the first version guessed "next Monday" and was wrong: the real start is after Tết 2027, date to be decided).
- **Outside work counts by timer, not by activity.** Ear time on YouTube and S1–S6 in the book happen away from the app; their timers keep running when you leave fullscreen.
- **Exit check "recognize ~90% of characters" is not required** — the study plan says "fail = carry forward".
- Lessons are placeholders (Bài 1–10) until the book's table of contents is known.
- **Today's session follows your progress, not the weekday** (reviewer finding): the first unfinished S1–S6 of the current lesson, then the exit test. Passing mid-week starts the next lesson at S1, never mid-cycle. The plan is built from progress as of the start of today, so it doesn't change during the day.
- **Study time counts real elapsed time**, not timer ticks: Chrome slows timers in hidden tabs to once a minute (reviewer finding).
- **Tutor months count from the start date**, like the milestones. A booked tutor session stays on a tired day.
- Not built: the "every 5 lessons, one review session" rule.

Next (when the book is here): lesson audio import → sentence split with Whisper (zh) → S1 blind listening and S4 sentence-by-sentence shadowing with per-sentence tone lines → S6 output recorder.

---

# v3 — lesson audio, S1 and S4 (built 2026-12-01, before the book)

| # | Step | Done |
|---|---|---|
| 0 | mlx-whisper in `apps/mandarin/.venv` (1.3 GB incl. PyTorch) using the already-downloaded large-v3-turbo model | ✓ |
| 1 | Sample dialogue (8 lines, my own text) read by Mac voices Tingting + Reed — testing only | ✓ |
| 2 | `import:lesson`: audio → `data/books/<lesson>/`; audio route with byte ranges | ✓ |
| 3 | `split:lesson`: Whisper → sentences (8/8, 1.5% wrong characters on the sample); play + fix each sentence | ✓ |
| 4 | S1 player: 3× text hidden, auto-ticks, notes | ✓ |
| 5 | S4 shadowing: stages A–E per sentence, record, native → yours, "single worst thing" note | ✓ |

Decisions:
- **S4 feedback by ear, no pitch lines.** Tested first: whole-sentence lines can't tell the same sentence from a different one (see the README). The user chose "by ear". A later experiment could align syllables with Whisper on your recording; untested.
- **Sentence text is editable** and the book is the truth; Whisper's version is kept to undo.
- **Text hidden by default** on the lesson page (S1 = book closed), and the full list is hidden during S4.
- **"Record stage E" needs 2 takes per sentence** (reviewer finding): the plan's loop is record → fix the single worst thing → re-record.
- **A new split or import removes the old S4 recordings and progress** (reviewer finding): they are stored by sentence number, which means another sentence after a re-split.

When the book arrives: fix `content/lessons.json` (titles, count), import + split each lesson, set the start date.
