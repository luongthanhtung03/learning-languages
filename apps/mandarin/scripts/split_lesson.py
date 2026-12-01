"""Split a lesson's dialogue audio into sentences with mlx-whisper (word timestamps).

Usage: .venv/bin/python scripts/split_lesson.py <audio> <out.json>
Writes [{"start": s, "end": s, "text": "..."}, ...] and prints progress as JSON lines on stdout:
  {"stage": "...", "elapsed": seconds}  every few seconds, so a slow run never looks stuck.

Env: MANDARIN_WHISPER_MODEL (default mlx-community/whisper-large-v3-turbo, already in ~/.cache/huggingface)
"""

import json
import os
import re
import sys
import threading
import time

ENDS = re.compile(r"[。？！?!]$")  # a word ending with one of these closes a sentence
PAD = 0.15  # seconds of margin around each sentence, so playback doesn't clip the first or last sound
# Whisper often writes ASCII punctuation in Chinese text; show the full-width forms the book uses
FULL_WIDTH = str.maketrans({",": "，", "?": "？", "!": "！", ":": "：", ";": "；"})

started = time.time()
stage = "starting"


def emit(**obj):
    print(json.dumps({**obj, "elapsed": round(time.time() - started, 1)}, ensure_ascii=False), flush=True)


def heartbeat(stop: threading.Event):
    while not stop.wait(5):
        emit(stage=stage)


def sentences_from(segments):
    out = []
    for seg in segments:
        words = [w for w in seg.get("words", []) if w["word"].strip()]
        current = []
        for w in words:
            current.append(w)
            if ENDS.search(w["word"].strip()):
                out.append(current)
                current = []
        if current:  # a segment that ends without 。？！ is still its own sentence
            out.append(current)
    return [
        {"start": ws[0]["start"], "end": ws[-1]["end"], "text": "".join(w["word"] for w in ws).strip().translate(FULL_WIDTH)}
        for ws in out
    ]


def pad(sentences, duration):
    """Add margin without overlapping the neighbours."""
    for i, s in enumerate(sentences):
        prev_end = sentences[i - 1]["end"] if i else 0.0
        next_start = sentences[i + 1]["start"] if i + 1 < len(sentences) else duration
        s["start"] = round(max(prev_end, s["start"] - PAD, 0.0), 2)
        s["end"] = round(min(next_start, s["end"] + PAD, duration), 2)
    return sentences


def main():
    global stage
    audio, out_path = sys.argv[1:3]
    stop = threading.Event()
    threading.Thread(target=heartbeat, args=(stop,), daemon=True).start()
    try:
        stage = "loading Whisper"
        emit(stage=stage)
        import mlx_whisper

        stage = "transcribing"
        emit(stage=stage)
        result = mlx_whisper.transcribe(
            audio,
            path_or_hf_repo=os.environ.get("MANDARIN_WHISPER_MODEL", "mlx-community/whisper-large-v3-turbo"),
            language="zh",
            word_timestamps=True,
            initial_prompt="以下是普通话的句子。",  # "the following are Mandarin sentences": nudges simplified characters
            condition_on_previous_text=False,
        )
        segments = result.get("segments", [])
        duration = max([s["end"] for s in segments] + [0.0])
        sentences = pad(sentences_from(segments), duration + PAD)
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(sentences, f, ensure_ascii=False)
        emit(stage="done", sentences=len(sentences))
    finally:
        stop.set()


if __name__ == "__main__":
    main()
