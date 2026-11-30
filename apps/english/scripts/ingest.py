"""Transcribe a podcast episode that has no transcript, and split it into timed sentences.

Usage: python ingest.py <audio.mp3> <out.json> [max_minutes]
Output: {"model", "duration", "sentences": [{"idx", "text", "start", "end"}]}
Prints progress lines as JSON ({"progress": 0.42}) to stdout.

Only the first max_minutes are kept (cut at a sentence end), so long shows stay one practice session
and Whisper doesn't spend CPU on the rest.

Env: WHISPER_MODEL (default small.en), WHISPER_DEVICE (default cpu), WHISPER_COMPUTE (default int8)
"""

import json
import os
import sys

MAX_WORDS = 40  # force a break in run-on speech so dictation and shadowing get usable sentences
MIN_WORDS = 3   # "Right." on its own joins the next sentence


def emit(obj):
    print(json.dumps(obj), flush=True)


def main():
    audio, out_path = sys.argv[1:3]
    max_seconds = float(sys.argv[3]) * 60 if len(sys.argv) > 3 and sys.argv[3] not in ("", "0", "null") else None

    from faster_whisper import WhisperModel

    model_name = os.environ.get("WHISPER_MODEL", "small.en")
    emit({"stage": "loading model", "model": model_name})
    model = WhisperModel(
        model_name,
        device=os.environ.get("WHISPER_DEVICE", "cpu"),
        compute_type=os.environ.get("WHISPER_COMPUTE", "int8"),
    )
    segments, info = model.transcribe(
        audio,
        language="en",
        word_timestamps=True,
        vad_filter=True,  # skip music and silence between stories
        condition_on_previous_text=True,  # better punctuation, which is how sentences are found
    )
    duration = float(info.duration)
    target = min(duration, max_seconds) if max_seconds else duration
    emit({"stage": "transcribing", "duration": duration})

    sentences, cur = [], []

    def close():
        if not cur:
            return
        text = " ".join(w["w"] for w in cur).strip()
        sentences.append({"idx": len(sentences), "text": text, "start": round(cur[0]["start"], 2), "end": round(cur[-1]["end"], 2)})
        cur.clear()

    done = False
    for seg in segments:
        for w in seg.words or []:
            word = w.word.strip()
            if not word:
                continue
            cur.append({"w": word, "start": float(w.start), "end": float(w.end)})
            ends = word.rstrip("\"'”’)]")[-1:] in (".", "?", "!") and len(cur) >= MIN_WORDS
            if ends or len(cur) >= MAX_WORDS:
                close()
                if max_seconds and w.end >= max_seconds:
                    done = True
                    break
        emit({"progress": round(min(seg.end / max(target, 0.1), 1.0), 3)})
        if done:
            break
    if not done:
        close()

    with open(out_path, "w", encoding="utf-8") as f:
        json.dump({"model": model_name, "duration": round(sentences[-1]["end"] if sentences else 0, 2), "sentences": sentences}, f)
    emit({"done": True})


if __name__ == "__main__":
    main()
