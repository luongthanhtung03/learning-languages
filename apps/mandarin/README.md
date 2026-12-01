# Mandarin practice

A local web app for [chinese-self-study-plan.md](../../chinese-self-study-plan.md):
- **Today + focus:** the day's 2h30 plan (Block A + B) by phase and weekday, in a fullscreen focus room, with study time against the goal.
- **Phase 0, tone trainer:** hear a native speaker, record yourself, and see **your pitch line next to the native line**. Plus an ear quiz: hear a syllable, name its tone.
- **Phase 1, lessons:** Msutong lessons with S1–S6 checklists and the exit test that unlocks the next lesson (placeholder lessons until the book is here). Lesson audio is imported and split into sentences with Whisper; S1 has a blind-listening player, S4 a sentence-by-sentence shadowing coach.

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

`data/` (audio, recordings, `app.db`) and `.venv/` are not committed.

**Lesson audio** (once you have the book) needs Whisper, which runs in its own Python environment (~1.3 GB, includes PyTorch). It uses the `mlx-community/whisper-large-v3-turbo` model from `~/.cache/huggingface` (downloaded on first use if missing, ~1.6 GB):

```bash
python3 -m venv .venv && .venv/bin/python -m pip install -r requirements.txt

npm run import:lesson -- msutong-1-01 ~/path/to/bai1-dialogue.mp3   # copy into data/books/ (--replace to swap)
npm run split:lesson -- msutong-1-01                                # Whisper → sentences (--replace to redo)
```

Then fix any wrong text on the lesson page (the book is the truth). To try it without the book: `npm run sample:lesson` makes a Mac-voice test dialogue in `data/books/sample/sample.mp3`.

## Pages

| Page | What |
|---|---|
| `/` | **Today:** first run asks for your start date (never guessed). Then: Block A and B items for today (by start date, phase and progress), tick them off, "tired today" (Block A only), minutes studied vs 2h30. **Begin** opens the focus room. Change the start date at the bottom |
| `/focus` | Fullscreen, only today's items. In-app items open inside; outside items (ear time, flashcards, tutor) get a countdown that keeps running when you leave fullscreen. Leaving fullscreen pauses the rest. Hold "hold to leave" 5 s to quit early |
| `/lessons` | Lessons with status (passed / current) and steps done |
| `/lessons/<id>?s=<1–7>` | S1–S6 checklists from the study plan, a session timer, and the exit test (7). **Pass** needs the 3 required checks; then Today moves to the next lesson (from tomorrow). With audio: the dialogue player; "Show the text" (closed by default: S1 is book closed) to play and fix each sentence; **S1** plays the dialogue 3× with the text hidden + notes; **S4** coaches stages A (2× 1.0) · B (3× 0.75) · C (5×) · D (5×, 1 s lag) · E (3×, text hidden) per sentence, then record yourself (R, only in the Record stage), play native → yours, note the single worst thing, and record again (2 takes per sentence). Steps tick themselves when every sentence is done. A new split or import removes the old recordings, which belonged to the old sentences |
| `/drills` | Drill groups: the 4 tones · z/zh/j · -n/-ng and ü · 20 tone pairs · tone changes (sandhi) |
| `/practice/<group>` | ▶ native (**N**) → record (**Space**, stops by itself after 4 s) → both lines on one chart → ▶ yours (**Y**) → rate **G**ood / **A**gain (good moves to the next drill) · **← →** |
| `/quiz` | 20 random syllables (5 per tone). Keys **1–4** answer, **R** replay, **Enter** next. Target: 9 out of 10 |
| `/progress` | Study time (14 days vs goal), quiz score per tone (last 100, all time, per day), recordings per drill group, your recent recordings |

## Today's plan (`lib/plan.ts`)

| | Phase 0 (first 12 Mon–Sat days) | Phase 1 (after) |
|---|---|---|
| Block A | Ear quiz 20 · drill group of the day 35 (tones → z/zh/j → -n/-ng → tone pairs → sandhi) · redo "again" 20 | Flashcards 10 (20 on Monday) · the first session S1–S6 of the current lesson you haven't finished; after S6, the exit test |
| Block B | Ear time 75 (day 12: 45 + tutor pronunciation check 30) | Ear time 45 + review older lessons 30 · tutor instead on Saturday from month 2, also Wednesday from month 4 (months count from your start date) |
| Tired day | Block A + 10 min shadowing out loud (a booked tutor session stays) | same |

Today's plan uses your progress **as of the start of today**: passing a lesson or finishing a session this afternoon changes tomorrow's plan, not today's (so today's items don't change under you).

Sunday: off. Study time counts while you're active on a study page (input in the last 2 min, focus not paused), or while an outside/lesson timer runs.

**Content files:** `content/lessons.json` (fix titles and count from the book's mục lục: rename or append only, ids hold your progress) · `content/lesson-cycle.json` (S1–S6 steps and exit checks: reword freely, keep the ids).

## How the lines work

1. **Pitch** every 10 ms with **YIN** (`lib/pitch.ts`): compare the sound wave with a shifted copy of itself; the shift where they match is one vibration, pitch = 1 / that time.
2. **Clean-up:** octave errors folded back, jumps of > 4 semitones in 10 ms removed (a voice can't do that), blips under 50 ms dropped, a 5-frame median filter.
3. **Shape:** from the first to the last voiced moment, gaps filled, stretched to 40 points, in **semitones around the speaker's normal voice**. So a male and a female voice are compared by shape, not by height.
   - Native speakers' normal voice: measured once (252 Hz syllables, 257 Hz words, `lib/drills.ts`).
   - Yours: the median of your last 40 recordings in the tone-balanced groups (The 4 tones, 20 tone pairs). Other groups are mostly one tone and would skew it. Until you have 5, your line's height is a guess (its shape is still right).
4. Time is stretched, so in two-syllable words the syllables may not line up exactly if your rhythm differs. Compare the shape of each half.

## Checks

| Command | What it proves |
|---|---|
| `npm run test:pitch` | The engine names the tone of all ~1,660 native syllables (file names give the answer). Must be ≥ 90% on the files not used to tune it (now 93.9%). Also checks every drill's native line is usable |
| `npm run check:drills` | Every drill item has its audio file |
| `npm run check:plan` | Today's plan for a whole fake schedule: phases, Sundays, S1–S6, tutor days, tired days, 2h30 totals |
| `npm run check:split` | The Whisper sentence split on the sample dialogue (known text): sentence count, no overlaps, ≤ 5% wrong characters (now 8/8, 1.5%) |
| `npm run build:quiz` | Rebuilds `content/quiz-syllables.json`: leaves out 31 clipped recordings (< 100 ms of voice) |
| `npm run lint` · `npx tsc --noEmit` · `npm run build` | Lint, types, build |

There are no automatic tests for the pages; they were checked by hand in Chrome (with a fake microphone for the recording path, and faked fullscreen for the focus room: Chrome blocks real fullscreen for automated clicks).

## Known limits

- **S4 has no pitch lines, on purpose.** Whole-sentence lines were tested (same sentence vs different sentences, two voices, two speeds) and could not tell them apart: correlation 0.06–0.77 for the same sentence vs 0.01–0.60 for different ones. Feedback in S4 is by ear: native → yours.
- Chrome plays no sound before your first click on a page; the first ▶ is that click.
- All native lines come from **one speaker per set** (Chen Wang: syllables, Yue Tan: words). The tone-guess rules were tuned on Chen Wang.
- **Neutral tone** (谢谢 xièxie) has no fixed shape: look, don't judge.
- The audio has no 不 + T1/T2/T3 words (不吃, 不来), so the 不 drill only shows bú before T4.
- Drill ids are `<group>/<position>`: **only append** new items to a group, or old recordings point at the wrong drill.

Native audio: [audio-cmn](https://github.com/hugolpz/audio-cmn), CC-BY-SA (syllables: Chen Wang, words: Yue Tan).
