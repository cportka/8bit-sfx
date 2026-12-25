// What the 1.1 categories (gun, zap, smash, whoosh, crowd, aura) share on top of
// dsp.js: a resonant filter that can sweep, grains scattered through time, and
// the wrap-around versions of both that make a loop seamless.
//
// The 1.0 generators keep their own local helpers and don't import from here, so
// nothing in this file can move a sound that already has a name.

import { SR, MASTER_GAIN, QUANT_LEVELS, Lfsr, dcBlock, finish } from './dsp.js';

export const TAU = 2 * Math.PI;

/** Seconds to samples, never zero-length. */
export const secs = (s) => Math.max(1, Math.round(s * SR));

export const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

/** Glide from a to b at a constant musical rate: x = 0 gives a, x = 1 gives b. */
export const glide = (a, b, x) => a * Math.pow(b / a, x);

/** Peak magnitude of a buffer. */
export function peakOf(buf) {
  let p = 0.0;
  for (let i = 0; i < buf.length; i++) {
    const a = buf[i] < 0 ? -buf[i] : buf[i];
    if (a > p) p = a;
  }
  return p;
}

/** Scale a layer's peak to `target`, so mix gains mean the same thing everywhere. */
export function scaleTo(buf, target) {
  const p = peakOf(buf);
  if (p > 1e-9) {
    const g = target / p;
    for (let i = 0; i < buf.length; i++) buf[i] *= g;
  }
  return buf;
}

/**
 * State-variable filter, trapezoidal form: stable at any cutoff below Nyquist and
 * safe to retune every sample, which a plain biquad is not. One tick gives all
 * three outputs; `band` is scaled to unity at its centre whatever the Q.
 */
export class Svf {
  constructor(hz = 1000, q = 0.707) {
    this.s1 = 0.0;
    this.s2 = 0.0;
    this.set(hz, q);
  }

  set(hz, q = 0.707) {
    const g = Math.tan((Math.PI * Math.max(10, Math.min(hz, SR * 0.47))) / SR);
    this.k = 1 / q;
    this.a1 = 1 / (1 + g * (g + this.k));
    this.a2 = g * this.a1;
    this.a3 = g * this.a2;
    return this;
  }

  tick(x) {
    const v3 = x - this.s2;
    const v1 = this.a1 * this.s1 + this.a2 * v3;
    const v2 = this.s2 + this.a2 * this.s1 + this.a3 * v3;
    this.s1 = 2 * v1 - this.s1;
    this.s2 = 2 * v2 - this.s2;
    this.low = v2;
    this.band = this.k * v1;
    this.high = x - this.band - v2;
    return this;
  }
}

const asFn = (v) => (typeof v === 'function' ? v : () => v);

/**
 * LFSR noise through a moving filter, under an envelope.
 * @param {{period?: number, type?: 'low'|'band'|'high', hz: number|((t:number)=>number), q?: number,
 *   env?: (t:number)=>number}} o
 */
export function airNoise(rng, n, { period = 1, type = 'low', hz, q = 0.707, env = () => 1 }) {
  const nz = new Lfsr(rng, period);
  const f = new Svf();
  const hzAt = asFn(hz);
  const moving = typeof hz === 'function';
  if (!moving) f.set(hz, q);
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    if (moving) f.set(hzAt(t), q);
    out[i] = f.tick(nz.next())[type] * env(t);
  }
  return out;
}

/** Length in ms, for tags. */
export const msOf = (buf) => Math.round((buf.length / SR) * 1000);

/** Length in seconds to two places, for tags. */
export const secondsOf = (buf) => Math.round((buf.length / SR) * 100) / 100;

// Anything quieter than this leaves the 16-step DAC as silence (half a step, before gain).
const FLOOR = 0.5 / (QUANT_LEVELS / 2) / MASTER_GAIN;

/**
 * Finish a one-shot: block DC, fade the edges, peak-normalize, then cut the silence
 * off both ends. The cut matters at the front — a swell that spends its first 40 ms
 * below the quantizer's floor would simply sound late.
 */
export function master(buf, { inMs = 0.3, outMs = 6, target = 0.9, block = 0.997 } = {}) {
  if (block) dcBlock(buf, block);
  finish(buf, 1, inMs, outMs);
  scaleTo(buf, target);
  let from = 0;
  let to = buf.length;
  while (from < to - 1 && Math.abs(buf[from]) <= FLOOR) from++;
  while (to > from + 1 && Math.abs(buf[to - 1]) <= FLOOR) to--;
  return buf.slice(from, Math.min(buf.length, to + 1));
}

// --- seamless loops --------------------------------------------------------
// A loop clicks when its last sample doesn't lead into its first. So nothing here
// is faded or trimmed to fit: oscillators complete whole cycles, tails that run
// past the end wrap round to the start, and filters are already warmed up by a
// first lap when the lap that counts begins.

/** The nearest frequency that completes a whole number of cycles in n samples. */
export const fit = (hz, n) => (Math.max(1, Math.round((hz * n) / SR)) * SR) / n;

/** Run a stateful per-sample function round the loop twice; keep the second lap. */
export function lap(n, step) {
  for (let i = 0; i < n; i++) step(i);
  const out = new Array(n);
  for (let i = 0; i < n; i++) out[i] = step(i);
  return out;
}

/** One lap of LFSR noise, for feeding a filter inside `lap()`. */
export function noiseLap(rng, n, period = 1) {
  const nz = new Lfsr(rng, period);
  const out = new Array(n);
  for (let i = 0; i < n; i++) out[i] = nz.next();
  return out;
}

/** Mix `src` into a loop; whatever runs past the end comes round to the start. */
export function wrapAt(loop, src, offset, gain = 1.0) {
  const n = loop.length;
  let at = ((Math.round(offset) % n) + n) % n;
  for (let i = 0; i < src.length; i++) {
    loop[at] += src[i] * gain;
    if (++at === n) at = 0;
  }
  return loop;
}

/** Centre and normalize a loop. No fades: they are exactly what would make it pump. */
export function masterLoop(buf, target = 0.9) {
  let sum = 0.0;
  for (const v of buf) sum += v;
  const mean = sum / buf.length;
  for (let i = 0; i < buf.length; i++) buf[i] -= mean;
  return scaleTo(buf, target);
}
