// Pitch engine, shared by the browser (practice page) and Node (scripts/test-pitch.ts).
// Plain TypeScript with no imports, so Node can run it directly (type stripping).
//
// audio samples → pitch track (YIN, every 10 ms) → clean voiced span → shape in semitones → tone guess

export const SAMPLE_RATE = 16000; // decode everything at 16 kHz: plenty for voice pitch, 3× less work than 44.1k
const HOP = 0.01; // one pitch value every 10 ms
const WINDOW = 0.04; // 40 ms window: holds ≥ 2 periods of a 70 Hz voice
const MIN_HZ = 70;
const MAX_HZ = 500;

export type Frame = { t: number; hz: number | null };

/**
 * YIN pitch detection for one frame (de Cheveigné & Kawahara, 2002).
 * Idea: a voiced sound repeats itself. Shift the wave by `tau` samples and measure how different it is;
 * the first shift where the difference is very small is one period, and pitch = sampleRate / period.
 */
export function yin(frame: Float32Array, sampleRate: number, threshold = 0.3): number | null {
  const maxTau = Math.min(Math.floor(sampleRate / MIN_HZ), Math.floor(frame.length / 2));
  const minTau = Math.floor(sampleRate / MAX_HZ);
  const n = frame.length - maxTau;
  const d = new Float32Array(maxTau + 1);
  // 1. difference function: how different the wave is from itself shifted by tau
  for (let tau = 1; tau <= maxTau; tau++) {
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const diff = frame[i] - frame[i + tau];
      sum += diff * diff;
    }
    d[tau] = sum;
  }
  // 2. cumulative mean normalisation: removes the trivial "tau = 0 is always best" answer
  const cmnd = new Float32Array(maxTau + 1);
  cmnd[0] = 1;
  let running = 0;
  for (let tau = 1; tau <= maxTau; tau++) {
    running += d[tau];
    cmnd[tau] = running === 0 ? 1 : (d[tau] * tau) / running;
  }
  // 3. first dip under the threshold (taking the bottom of that dip), not the global minimum: avoids octave-too-low errors
  let tau = minTau;
  for (; tau <= maxTau; tau++) {
    if (cmnd[tau] < threshold) {
      while (tau + 1 <= maxTau && cmnd[tau + 1] < cmnd[tau]) tau++;
      break;
    }
  }
  if (tau > maxTau) return null; // nothing periodic enough: unvoiced (s, sh, x…) or silence
  // 4. parabolic interpolation between samples for a finer period, only around a real dip and by at most 1 sample
  let period = tau;
  if (tau > 1 && tau < maxTau) {
    const a = cmnd[tau - 1], b = cmnd[tau], c = cmnd[tau + 1];
    const denom = a - 2 * b + c;
    if (b <= a && b <= c && denom > 0) period = tau + Math.max(-1, Math.min(1, (a - c) / (2 * denom)));
  }
  const hz = sampleRate / period;
  return Number.isFinite(hz) && hz >= MIN_HZ * 0.9 && hz <= MAX_HZ * 1.1 ? hz : null;
}

export type TrackOptions = { threshold?: number; gate?: number };

/** Pitch every 10 ms. Frames quieter than `gate` × the loudest frame count as silence. */
export function pitchTrack(samples: Float32Array, sampleRate = SAMPLE_RATE, { threshold = 0.3, gate = 0.1 }: TrackOptions = {}): Frame[] {
  const win = Math.round(WINDOW * sampleRate);
  const hop = Math.round(HOP * sampleRate);
  const rms: number[] = [];
  for (let start = 0; start + win <= samples.length; start += hop) {
    let sum = 0;
    for (let i = start; i < start + win; i++) sum += samples[i] * samples[i];
    rms.push(Math.sqrt(sum / win));
  }
  const loudest = Math.max(0, ...rms);
  const frames: Frame[] = [];
  for (let k = 0; k < rms.length; k++) {
    const start = k * hop;
    const hz = rms[k] < loudest * gate ? null : yin(samples.subarray(start, start + win), sampleRate, threshold);
    frames.push({ t: (start + win / 2) / sampleRate, hz });
  }
  return cleanTrack(frames);
}

const median = (xs: number[]) => {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export const semitones = (hz: number, refHz: number) => 12 * Math.log2(hz / refHz);

/**
 * Fixes the usual detector mistakes:
 * - octave jumps: a value ~double or ~half the track's median is folded back
 * - blips: voiced runs shorter than 50 ms are noise, not speech
 * - jitter: a 5-frame median filter
 */
function cleanTrack(frames: Frame[]): Frame[] {
  const voiced = frames.filter((f) => f.hz !== null).map((f) => f.hz as number);
  const mid = median(voiced);
  if (!Number.isFinite(mid)) return frames;
  let out = frames.map((f) => {
    if (f.hz === null) return f;
    let hz = f.hz;
    while (semitones(hz, mid) > 9) hz /= 2;
    while (semitones(hz, mid) < -9) hz *= 2;
    return { t: f.t, hz };
  });
  // a jump of > 4 semitones within 10 ms is a detector error, not a voice: split there, keep the longest piece of each run
  let r = 0;
  while (r < out.length) {
    if (out[r].hz === null) { r++; continue; }
    let e = r;
    while (e < out.length && out[e].hz !== null) e++;
    const pieces: [number, number][] = [];
    let p = r;
    for (let k = r + 1; k <= e; k++) {
      if (k === e || Math.abs(semitones(out[k].hz as number, out[k - 1].hz as number)) > 4) {
        pieces.push([p, k]);
        p = k;
      }
    }
    const [ks, ke] = pieces.reduce((a, b) => (b[1] - b[0] > a[1] - a[0] ? b : a));
    for (let k = r; k < e; k++) if (k < ks || k >= ke) out[k] = { t: out[k].t, hz: null };
    r = e;
  }
  // drop short voiced runs
  let i = 0;
  while (i < out.length) {
    if (out[i].hz === null) { i++; continue; }
    let j = i;
    while (j < out.length && out[j].hz !== null) j++;
    if (j - i < 5) for (let k = i; k < j; k++) out[k] = { t: out[k].t, hz: null };
    i = j;
  }
  // median filter over voiced neighbours
  out = out.map((f, k) => {
    if (f.hz === null) return f;
    const near: number[] = [];
    for (let m = Math.max(0, k - 2); m <= Math.min(out.length - 1, k + 2); m++) if (out[m].hz !== null) near.push(out[m].hz as number);
    return { t: f.t, hz: median(near) };
  });
  return out;
}

/** Median pitch of the voiced frames: "this speaker's normal voice" for one recording. */
export function medianHz(frames: Frame[]): number {
  return median(frames.filter((f) => f.hz !== null).map((f) => f.hz as number));
}

/**
 * The tone line: from the first to the last voiced frame, gaps filled by straight lines,
 * resampled to `points` values in semitones around `refHz` (the speaker's normal voice).
 * Same length for every recording, so a native line and yours can be compared point by point.
 */
export function toShape(frames: Frame[], refHz: number, points = 40): number[] | null {
  const first = frames.findIndex((f) => f.hz !== null);
  if (first < 0) return null;
  let last = frames.length - 1;
  while (frames[last].hz === null) last--;
  const span = frames.slice(first, last + 1);
  if (span.length < 5) return null;
  const st: (number | null)[] = span.map((f) => (f.hz === null ? null : semitones(f.hz, refHz)));
  // fill gaps (e.g. the "x" in 学习) linearly between voiced neighbours
  for (let k = 0; k < st.length; k++) {
    if (st[k] !== null) continue;
    let e = k;
    while (st[e] === null) e++;
    const a = st[k - 1] as number, b = st[e] as number;
    for (let m = k; m < e; m++) st[m] = a + ((b - a) * (m - k + 1)) / (e - k + 1);
    k = e;
  }
  const vals = st as number[];
  return Array.from({ length: points }, (_, p) => {
    const x = (p / (points - 1)) * (vals.length - 1);
    const lo = Math.floor(x), hi = Math.min(vals.length - 1, lo + 1);
    return vals[lo] + (vals[hi] - vals[lo]) * (x - lo);
  });
}

/**
 * Guess the tone of ONE syllable from its shape (semitones around the speaker's normal voice).
 * Used to test the engine on native audio; the practice page shows lines and does not grade you.
 * Limits come from the native syllables (scripts/test-pitch.ts): T3 sits far below the speaker's
 * normal voice, T2 rises ≥ ~4 st, T4 falls, T1 stays high and flat.
 */
export function guessTone(shape: number[]): 1 | 2 | 3 | 4 {
  const n = shape.length;
  const avg = (a: number, b: number) => shape.slice(a, b).reduce((s, v) => s + v, 0) / (b - a);
  const k = Math.max(1, Math.round(n * 0.15));
  const rise = avg(n - k, n) - avg(0, k); // negative = falls
  const mean = avg(0, n);
  const low = Math.min(...shape);
  if (mean < -3) return 3;
  if (rise >= 3.5) return 2;
  if (rise <= -1.5) return 4;
  if (low < 0.5) return rise > 0 ? 2 : 4; // dips well under a T1's level
  return 1;
}
