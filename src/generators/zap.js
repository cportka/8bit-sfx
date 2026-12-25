// zap — `laser` for things that fire fast. Every one is over inside a tenth of a
// second, so a weapon on a 75 ms trigger gets separate shots instead of a wash.
//
// That budget is the whole design. There is no room for a tail, so each zap puts
// its identity in the first few milliseconds — where it starts, how steeply it
// moves, how dirty it is — and then gets out of the way. Every one lands on
// silence rather than being cut off, because at automatic rates a clipped tail
// is a click sixteen times a second.

import { SR, Lfsr, square, triangle, sawtooth, midi } from '../dsp.js';
import { TAU, Svf, clamp01, glide, master, msOf, secs } from '../shape.js';

const DUTY = { 0.125: '12.5%', 0.25: '25%', 0.5: '50%' };

/**
 * A pulse wave with its bias taken out. A 12.5% square spends most of its time at
 * -1, and under an envelope this short that lopsidedness is a low thud of its own.
 */
const pulse = (phase, duty) => square(phase, duty) + 1 - 2 * duty;

/** One variation. Returns Array<number> of samples in [-1,1]; sets rng.tags. */
export function gen(rng) {
  const style = rng.choice(['pew', 'pew', 'pew', 'needle', 'pulse', 'pulse', 'plasma', 'plasma', 'arc', 'chirp', 'scatter', 'thunk']);
  const dur = rng.uniform(0.045, 0.098);
  const n = secs(dur);
  const duty = rng.choice([0.125, 0.25, 0.5]);
  const out = new Array(n);
  // Attack in half a millisecond, then a curve that reaches zero on the last sample.
  const bend = rng.uniform(1.1, 2.6);
  const env = (t) => clamp01(t / 0.0005) * Math.pow(clamp01(1 - t / dur), bend);
  let phase = 0.0;

  if (style === 'pew') {
    // the classic, compressed: most of the fall happens in the first third
    const f0 = midi(rng.uniform(88, 104));
    const f1 = midi(rng.uniform(52, 72));
    const curve = rng.uniform(0.35, 0.8);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      phase += glide(f0, f1, Math.pow(t / dur, curve)) / SR;
      out[i] = pulse(phase, duty) * env(t);
    }
    rng.tags = { style, from_hz: Math.round(f0), to_hz: Math.round(f1), duty };
  } else if (style === 'needle') {
    // thin and high, barely moving: a pinprick
    const f0 = rng.uniform(3000, 5600);
    const f1 = f0 * rng.uniform(0.62, 0.9);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      phase += glide(f0, f1, t / dur) / SR;
      out[i] = (0.7 * triangle(phase) + 0.3 * pulse(phase, 0.125)) * env(t);
    }
    rng.tags = { style, from_hz: Math.round(f0), to_hz: Math.round(f1), duty: 0.125 };
  } else if (style === 'pulse') {
    // two or three steps down, held long enough to hear each
    const steps = rng.randint(2, 3);
    const f0 = midi(rng.randint(80, 98));
    const drop = rng.choice([5, 7, 12]);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const k = Math.min(steps - 1, Math.floor((t / dur) * steps * 1.25));
      phase += (f0 * Math.pow(2, (-drop * k) / 12)) / SR;
      out[i] = pulse(phase, duty) * env(t);
    }
    rng.tags = { style, from_hz: Math.round(f0), steps, drop, duty };
  } else if (style === 'plasma') {
    // one oscillator bending another: a wet, hollow buzz with weight behind it
    const f0 = rng.uniform(420, 1300);
    const f1 = f0 * rng.uniform(0.25, 0.55);
    const ratio = rng.uniform(1.3, 3.7);
    const depth = rng.uniform(1.2, 4.0);
    let mod = 0.0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const f = glide(f0, f1, t / dur);
      mod += (f * ratio) / SR;
      phase += f / SR;
      out[i] = Math.tanh(1.8 * triangle(phase + (depth * Math.exp((-3 * t) / dur) * Math.sin(TAU * mod)) / 4)) * env(t);
    }
    rng.tags = { style, from_hz: Math.round(f0), to_hz: Math.round(f1), ratio: Math.round(ratio * 10) / 10, duty: 0.5 };
  } else if (style === 'arc') {
    // electricity: a mains-rate buzz tearing up bright noise
    const buzz = rng.uniform(90, 240);
    const hz = rng.uniform(2200, 5200);
    const nz = new Lfsr(rng, rng.randint(1, 2));
    const f = new Svf(hz, 1.4);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      phase += (buzz * (1 + 0.5 * nz.out * Math.exp(-t / 0.02))) / SR;
      const gate = 0.35 + 0.65 * (square(phase, 0.4) > 0 ? 1 : 0);
      out[i] = (1.3 * f.tick(nz.next()).band + 0.35 * sawtooth(phase * 3)) * gate * env(t);
    }
    rng.tags = { style, buzz_hz: Math.round(buzz), from_hz: Math.round(hz), duty: 0.5 };
  } else if (style === 'chirp') {
    // the only one that goes up: a charge let go too early
    const f0 = midi(rng.uniform(60, 78));
    const f1 = f0 * rng.uniform(2.2, 5.0);
    const curve = rng.uniform(0.7, 1.8);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      phase += glide(f0, f1, Math.pow(t / dur, curve)) / SR;
      out[i] = pulse(phase, duty) * env(t);
    }
    rng.tags = { style, from_hz: Math.round(f0), to_hz: Math.round(f1), duty };
  } else if (style === 'scatter') {
    // sample-and-hold: the pitch jumps every few milliseconds, falling overall
    const f0 = rng.uniform(1600, 3800);
    const hold = secs(rng.uniform(0.0035, 0.008));
    let f = f0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      if (i % hold === 0) f = f0 * Math.pow(2, -1.8 * (t / dur) + rng.uniform(-0.55, 0.55));
      phase += f / SR;
      out[i] = pulse(phase, duty) * env(t);
    }
    rng.tags = { style, from_hz: Math.round(f0), jumps: Math.ceil(n / hold), duty };
  } else {
    // thunk: a low bolt with a noise head, for the slower, heavier end of fast
    const f0 = rng.uniform(520, 980);
    const f1 = f0 * rng.uniform(0.14, 0.3);
    const head = rng.uniform(0.35, 0.8);
    const nz = new Lfsr(rng, rng.randint(1, 3));
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      phase += glide(f0, f1, Math.pow(t / dur, 0.5)) / SR;
      out[i] = Math.tanh(1.6 * (pulse(phase, duty) * 0.7 + head * nz.next() * Math.exp(-t / 0.004))) * env(t);
    }
    rng.tags = { style, from_hz: Math.round(f0), to_hz: Math.round(f1), duty };
  }
  const done = master(out, { inMs: 0, outMs: 2 });
  rng.tags.ms = msOf(done);
  return done;
}

/** Catalog blurb from the tags gen() recorded. */
export function describe(t) {
  const duty = DUTY[t.duty];
  switch (t.style) {
    case 'pew': return `quick pew — ${t.from_hz} down to ${t.to_hz} Hz, ${duty} duty, ${t.ms} ms`;
    case 'needle': return `needle zap — thin ${t.from_hz} Hz prick easing to ${t.to_hz} Hz, ${t.ms} ms`;
    case 'pulse': return `pulse zap — ${t.steps} steps of ${t.drop} semitones down from ${t.from_hz} Hz, ${duty} duty, ${t.ms} ms`;
    case 'plasma': return `plasma zap — wet ${t.from_hz} to ${t.to_hz} Hz buzz, ${t.ratio}x modulator, ${t.ms} ms`;
    case 'arc': return `electric arc — ${t.buzz_hz} Hz buzz through ${t.from_hz} Hz noise, ${t.ms} ms`;
    case 'chirp': return `up-chirp zap — ${t.from_hz} up to ${t.to_hz} Hz, ${duty} duty, ${t.ms} ms`;
    case 'scatter': return `scatter zap — ${t.jumps} random jumps falling from ${t.from_hz} Hz, ${duty} duty, ${t.ms} ms`;
    default: return `bolt thunk — noise head on a ${t.from_hz} to ${t.to_hz} Hz drop, ${duty} duty, ${t.ms} ms`;
  }
}

/** Short phrase for the README category table. */
export const character = 'energy shots under a tenth of a second, short enough for automatic fire';
