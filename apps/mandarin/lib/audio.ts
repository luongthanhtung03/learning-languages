"use client";

import { SAMPLE_RATE, type Frame, medianHz, pitchTrack, toShape } from "./pitch";

export const SHAPE_POINTS = 40;

/** Decode any audio the browser can play (mp3, webm, m4a) to mono 16 kHz samples. */
export async function decode(data: ArrayBuffer): Promise<Float32Array> {
  const ctx = new OfflineAudioContext(1, 1, SAMPLE_RATE); // decodeAudioData resamples to the context's rate
  const buf = await ctx.decodeAudioData(data);
  if (buf.numberOfChannels === 1) return buf.getChannelData(0);
  const out = new Float32Array(buf.length);
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const ch = buf.getChannelData(c);
    for (let i = 0; i < out.length; i++) out[i] += ch[i] / buf.numberOfChannels;
  }
  return out;
}

export type Analysis = { frames: Frame[]; medianHz: number | null };

export function analyse(samples: Float32Array): Analysis {
  const frames = pitchTrack(samples);
  const m = medianHz(frames);
  return { frames, medianHz: Number.isFinite(m) ? m : null };
}

export const shapeOf = (a: Analysis, refHz: number) => toShape(a.frames, refHz, SHAPE_POINTS);

const nativeCache = new Map<string, Promise<Analysis>>();

/** Native audio is analysed once per page load. */
export function analyseUrl(url: string): Promise<Analysis> {
  let p = nativeCache.get(url);
  if (!p) {
    p = fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error(`Audio not found (${r.status})`);
        return r.arrayBuffer();
      })
      .then(decode)
      .then(analyse);
    p.catch(() => nativeCache.delete(url));
    nativeCache.set(url, p);
  }
  return p;
}
