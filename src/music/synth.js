// From a score to sound: five mono stems that add up to the song.
//
// The voices are the ones a chip had (pulse, triangle, a two-operator bell) with the
// edges cleaned up: oscillators are band-limited so high notes don't alias, and
// envelopes move in sixteen steps, which is most of what makes them sound like a
// chip. The drums are this library's own kick, snare, hihat, tom, cymbal and perc.
//
// Rendering is a generator, and so is every long pass inside it. It yields after each
// few milliseconds of work, so a game can spread a song over many frames; `run()`
// just drains it.

import { Rng, SR } from '../dsp.js';
import * as kick from '../generators/kick.js';
import * as snare from '../generators/snare.js';
import * as hihat from '../generators/hihat.js';
import * as tom from '../generators/tom.js';
import * as cymbal from '../generators/cymbal.js';
import * as perc from '../generators/perc.js';

const GEN = { kick, snare, hihat, tom, cymbal, perc };

export const STEMS = ['chords', 'bass', 'lead', 'beat', 'counter'];

/** Where each stem sits, -1 left to 1 right. */
export const PAN = { chords: -0.32, bass: 0, lead: 0.06, beat: 0, counter: 0.4 };

// How loud each stem is against the lead, in LU. Set by measurement, not by gain, so a
// thin pulse and a fat saw end up equally present.
const BALANCE = { lead: 0, bass: -3.2, chords: -6.5, beat: -2.2, counter: -7.5 };
const LOUDNESS = -16; // LUFS, the whole song
// Where each stem's peaks start to round off, at final level. One sharp woodblock in a
// quiet song would otherwise hold everything else down.
const CEILING = { lead: 0.42, bass: 0.42, chords: 0.3, beat: 0.52, counter: 0.24 };
const SLICE = 32768; // samples of effect work between yields

// --- drums -----------------------------------------------------------------

// Chosen by reading the catalog: "tight chip kick", "crisp snap", "cross-stick — woody".
const KITS = {
  full: {
    kick: ['kick_024', 'kick_176', 'kick_109', 'kick_184', 'kick_035', 'kick_043'],
    snare: ['snare_023', 'snare_131', 'snare_165', 'snare_063', 'snare_113', 'snare_033'],
    rim: ['snare_184', 'snare_087', 'snare_096'],
    hat: ['hihat_107', 'hihat_089', 'hihat_005', 'hihat_011', 'hihat_178', 'hihat_001'],
    tom: ['tom_102', 'tom_112', 'tom_116'],
  },
  small: {
    kick: ['kick_049', 'kick_063', 'kick_098', 'kick_117', 'kick_170'],
    snare: ['snare_025', 'snare_079', 'snare_114'],
    rim: ['perc_180', 'perc_102', 'perc_154', 'perc_009'],
    hat: ['hihat_099', 'hihat_156', 'hihat_059', 'hihat_010', 'hihat_183'],
    tom: ['tom_102', 'tom_116'],
  },
  wood: {
    kick: ['kick_049', 'kick_063', 'kick_098', 'kick_117'],
    snare: ['snare_025', 'snare_079', 'snare_114'],
    rim: ['perc_102', 'perc_154', 'perc_180'],
    hat: ['hihat_099', 'hihat_156', 'hihat_059', 'hihat_010'],
    tom: ['tom_102', 'tom_116'],
  },
  hand: {
    kick: ['kick_049', 'kick_063', 'kick_098', 'kick_170'],
    snare: ['snare_025', 'snare_079', 'snare_114', 'snare_104'],
    rim: ['perc_102', 'perc_154'],
    hat: ['hihat_099', 'hihat_156', 'hihat_059'],
    tom: ['tom_102', 'tom_116'],
  },
  machine: {
    kick: ['kick_171', 'kick_072', 'kick_200', 'kick_168'],
    snare: ['snare_025', 'snare_079', 'snare_114', 'snare_104', 'snare_140'],
    rim: ['perc_180', 'perc_009', 'snare_096'],
    hat: ['hihat_015', 'hihat_089', 'hihat_107', 'hihat_009'],
    tom: ['tom_112', 'tom_102'],
  },
  heavy: {
    kick: ['kick_155', 'kick_119', 'kick_104', 'kick_158'],
    snare: ['snare_014', 'snare_041', 'snare_147', 'snare_010', 'snare_116'],
    rim: ['snare_184', 'snare_087'],
    hat: ['hihat_107', 'hihat_005', 'hihat_011', 'hihat_178'],
    tom: ['tom_013', 'tom_118'],
  },
};
const ANY_KIT = {
  open: ['hihat_136', 'hihat_198', 'hihat_137', 'hihat_191'],
  crash: ['cymbal_015', 'cymbal_049', 'cymbal_146', 'cymbal_000', 'cymbal_088'],
  shaker: ['perc_032', 'perc_113', 'perc_005', 'perc_122'],
  tambourine: ['perc_118', 'perc_116', 'perc_093', 'perc_100'],
  block: ['perc_186', 'perc_029', 'perc_047', 'perc_195', 'perc_110'],
  conga: ['perc_126', 'perc_016', 'perc_077', 'perc_182', 'perc_120'],
};
const DRUM_LEVEL = {
  kick: 1.0, snare: 0.8, rim: 0.5, hat: 0.3, open: 0.3, crash: 0.42, shaker: 0.24, tambourine: 0.32,
  block: 0.42, conga: 0.6, tom: 0.75, tomHigh: 0.7, tomMid: 0.75, tomLow: 0.8,
};
const TOM_RATE = { tomHigh: 1.5, tomMid: 1.2, tomLow: 0.95, tom: 1.0 };

const drumCache = new Map();
/** One of the library's drums at full resolution, peak 1, optionally re-pitched. */
function drumSample(name, rate = 1) {
  const key = `${name}@${rate}`;
  let out = drumCache.get(key);
  if (!out) {
    const raw = GEN[name.slice(0, name.indexOf('_'))].gen(new Rng(name));
    let peak = 1e-9;
    for (const v of raw) peak = Math.max(peak, Math.abs(v));
    const n = Math.floor((raw.length - 1) / rate);
    out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = i * rate;
      const k = Math.floor(x);
      out[i] = (raw[k] + (raw[k + 1] - raw[k]) * (x - k)) / peak;
    }
    drumCache.set(key, out);
  }
  return out;
}

/** Mix a sample into a stem at a level. */
function add(buf, sample, at, level) {
  const n = Math.min(sample.length, buf.length - at);
  for (let i = 0; i < n; i++) buf[at + i] += sample[i] * level;
}

// --- tuned voices ----------------------------------------------------------

// a/d/s/r: attack, decay time, sustain level, release. cut: lowpass, Hz (0 = open).
// vib: depth in semitones once a note has settled. ring: seconds a struck note lasts.
const VOICE = {
  pulse12: { wave: 'pulse', duty: 0.125, a: 0.003, d: 0.12, s: 0.62, r: 0.03, cut: 6500, vib: 0.16 },
  pulse25: { wave: 'pulse', duty: 0.25, a: 0.003, d: 0.16, s: 0.68, r: 0.035, cut: 6500, vib: 0.18 },
  pulse50: { wave: 'pulse', duty: 0.5, a: 0.005, d: 0.2, s: 0.72, r: 0.04, cut: 5200, vib: 0.2 },
  saw: { wave: 'saw', a: 0.006, d: 0.22, s: 0.7, r: 0.045, cut: 5000, vib: 0.17, twin: 0.07 },
  tri: { wave: 'tri', a: 0.006, d: 0.25, s: 0.8, r: 0.05, cut: 0, vib: 0.18 },
  reed: { wave: 'pulse', duty: 0.38, a: 0.035, d: 0.3, s: 0.85, r: 0.06, cut: 2700, vib: 0.26 },
  organ: { wave: 'organ', a: 0.012, d: 0.1, s: 0.95, r: 0.07, cut: 0, vib: 0 },
  pad: { wave: 'saw', a: 0.22, d: 0.4, s: 0.85, r: 0.4, cut: 1500, vib: 0, twin: 0.12 },
  pluck: { wave: 'pulse', duty: 0.25, struck: true, ring: 0.2, a: 0.002, r: 0.09, cut: 4200, vib: 0 },
  bell: { wave: 'bell', struck: true, ring: 0.55, a: 0.002, r: 0.3, cut: 0, vib: 0 },
};
/** Bass gets its own reading of a voice: rounder, shorter, and audible on a phone. */
const LOW = {
  tri: { wave: 'lowtri', a: 0.004, d: 0.3, s: 0.8, r: 0.03, cut: 0, vib: 0 },
  saw: { wave: 'saw', a: 0.004, d: 0.22, s: 0.7, r: 0.03, cut: 900, vib: 0, twin: 0.05 },
  pulse25: { wave: 'pulse', duty: 0.25, a: 0.004, d: 0.2, s: 0.65, r: 0.03, cut: 1300, vib: 0 },
  organ: { wave: 'organ', a: 0.01, d: 0.1, s: 0.9, r: 0.05, cut: 0, vib: 0 },
};

const TABLE = 4096;
const SINE = Float32Array.from({ length: TABLE + 1 }, (_, i) => Math.sin((2 * Math.PI * i) / TABLE));
const ORGAN = Float32Array.from({ length: TABLE + 1 }, (_, i) => {
  const x = (2 * Math.PI * i) / TABLE;
  return 0.5 * (Math.sin(x) + 0.55 * Math.sin(2 * x) + 0.32 * Math.sin(3 * x) + 0.2 * Math.sin(4 * x) + 0.12 * Math.sin(6 * x) + 0.1 * Math.sin(8 * x));
});
const look = (table, phase) => {
  const x = phase * TABLE;
  const k = Math.floor(x);
  return table[k] + (table[k + 1] - table[k]) * (x - k);
};

/** Rounds the corner of a jump at phase 0, which is where aliasing comes from (PolyBLEP). */
const corner = (p, dp) => {
  if (p < dp) { const x = p / dp; return x + x - x * x - 1; }
  if (p > 1 - dp) { const x = (p - 1) / dp; return x * x + x + x + 1; }
  return 0;
};

const CONTROL = 128; // samples per envelope step, about 170 a second

/** Mix one note into a stem. */
function note(buf, at, held, midi, level, v) {
  const hz = 440 * 2 ** ((midi - 69) / 12);
  const release = Math.round(v.r * SR);
  // whole control steps, so the last one lands on silence rather than near it
  const total = Math.min(buf.length - at, Math.ceil((held + release) / CONTROL) * CONTROL);
  if (total <= 0) return;
  const attack = Math.max(1, v.a * SR);
  const step = hz / SR;
  const lp = v.cut ? 1 - Math.exp((-2 * Math.PI * Math.min(v.cut, SR * 0.45)) / SR) : 1;
  let p = 0;
  let q = 0.37;
  let mod = 0;
  let y = 0;
  let env = 0;
  const twin = v.twin ? 2 ** (v.twin / 12) : 0;
  for (let i = 0; i < total; i += CONTROL) {
    // pitch and level move once per control step; the level glides between steps
    const t = i / SR;
    let target;
    if (v.struck) target = Math.exp(-t / v.ring);
    else target = v.s + (1 - v.s) * Math.exp(-t / (v.d * 0.5));
    if (i < attack) target *= Math.min(1, (i + CONTROL) / attack);
    if (i + CONTROL > held) target *= Math.max(0, 1 - (i + CONTROL - held) / Math.max(CONTROL, release));
    target = Math.round(target * 15) / 15; // sixteen volume steps
    const glide = (target * level - env) / CONTROL;
    const settled = v.vib && t > 0.22 ? Math.min(1, (t - 0.22) / 0.25) : 0;
    const dp = settled ? step * (1 + settled * v.vib * 0.0578 * look(SINE, (t * 5.6) % 1)) : step;
    const end = Math.min(total, i + CONTROL);
    const bright = v.wave === 'bell' ? 0.32 * Math.exp(-t / 0.16) + 0.05 : 0;
    for (let j = i; j < end; j++) {
      let s;
      if (v.wave === 'pulse') {
        let fall = p + 1 - v.duty;
        if (fall >= 1) fall -= 1;
        s = (p < v.duty ? 1 : -1) + corner(p, dp) - corner(fall, dp) + 1 - 2 * v.duty;
      } else if (v.wave === 'saw') {
        s = 1 - 2 * p + corner(p, dp);
        if (twin) {
          s = 0.6 * s + 0.6 * (1 - 2 * q + corner(q, dp * twin));
          q += dp * twin;
          if (q >= 1) q -= 1;
        }
      } else if (v.wave === 'tri') {
        s = 1.25 * (4 * Math.abs(p - 0.5) - 1);
      } else if (v.wave === 'lowtri') {
        // a triangle pushed a little: the added harmonics are what a small speaker plays
        const x = 4 * Math.abs(p - 0.5) - 1;
        s = 1.9 * x - 0.72 * x * x * x;
      } else if (v.wave === 'organ') {
        s = look(ORGAN, p);
      } else {
        let m = p + bright * look(SINE, mod);
        m -= Math.floor(m);
        s = 1.1 * look(SINE, m);
        mod += dp * 3.007;
        if (mod >= 1) mod -= Math.floor(mod);
      }
      p += dp;
      if (p >= 1) p -= 1;
      y += lp * (s - y);
      env += glide;
      buf[at + j] += y * env;
    }
  }
}

// --- the room --------------------------------------------------------------

// The loops below run over every sample of every stem, so they are plain functions
// working on a slice, with their state unpacked into locals; `sliced` walks them
// along the buffer. The same loops written straight into a generator run several
// times slower.

function* sliced(length, step) {
  for (let i = 0; i < length; i += SLICE) {
    step(i, Math.min(length, i + SLICE));
    yield;
  }
}

// In a rest, a filter rings down towards zero for ever, and processors are very slow
// with numbers that small. Adding this keeps silence cheap; it is 360 dB down.
const HUSH = 1e-18;

/** Tempo-locked echo, each repeat darker than the last. */
function* echo(buf, delay, feedback, wet) {
  const line = new Float32Array(delay);
  let at = 0;
  let low = 0;
  yield* sliced(buf.length, (from, to) => {
    let k = at;
    let dark = low;
    for (let i = from; i < to; i++) {
      const heard = line[k];
      dark += 0.35 * (heard - dark) + HUSH;
      line[k] = buf[i] + dark * feedback;
      buf[i] += heard * wet;
      if (++k === delay) k = 0;
    }
    at = k;
    low = dark;
  });
}

/** Add one feedback comb's output to `out`. */
function comb(buf, out, from, to, c, feedback) {
  const { line } = c;
  const n = line.length;
  let { k, low } = c;
  for (let i = from; i < to; i++) {
    const heard = line[k];
    low += 0.45 * (heard - low) + HUSH;
    line[k] = buf[i] + low * feedback;
    if (++k === n) k = 0;
    out[i - from] += heard;
  }
  c.k = k;
  c.low = low;
}

/** Smear `out` with one allpass. */
function allpass(out, n, p) {
  const { line } = p;
  let { k } = p;
  for (let i = 0; i < n; i++) {
    const held = line[k];
    const inside = out[i] + held * 0.5;
    line[k] = inside;
    out[i] = held - inside * 0.5;
    if (++k === line.length) k = 0;
  }
  p.k = k;
}

/** A small, cheap room: four combs into two allpasses. */
function* room(buf, size, wet) {
  const combs = [1031, 1123, 1217, 1327].map((n) => ({ line: new Float32Array(Math.round(n * (0.7 + size))), k: 0, low: 0 }));
  const passes = [347, 113].map((n) => ({ line: new Float32Array(n), k: 0 }));
  const feedback = 0.68 + 0.17 * size;
  const out = new Float32Array(SLICE);
  yield* sliced(buf.length, (from, to) => {
    out.fill(0);
    for (const c of combs) comb(buf, out, from, to, c, feedback);
    for (const p of passes) allpass(out, to - from, p);
    const g = 0.25 * wet;
    for (let i = from; i < to; i++) buf[i] += out[i - from] * g;
  });
}

// --- loudness --------------------------------------------------------------

/** Biquad coefficients of the two K-weighting filters (ITU-R BS.1770) at our rate. */
const K = (() => {
  const shelf = () => {
    const A = Math.pow(10, 3.99984385397 / 40);
    const w = (2 * Math.PI * 1681.9744509555319) / SR;
    const alpha = Math.sin(w) / (2 * 0.7071752369554193);
    const c = Math.cos(w);
    const r = 2 * Math.sqrt(A) * alpha;
    const a0 = A + 1 - (A - 1) * c + r;
    return [(A * (A + 1 + (A - 1) * c + r)) / a0, (-2 * A * (A - 1 + (A + 1) * c)) / a0, (A * (A + 1 + (A - 1) * c - r)) / a0,
      (2 * (A - 1 - (A + 1) * c)) / a0, (A + 1 - (A - 1) * c - r) / a0];
  };
  const highpass = () => {
    const w = (2 * Math.PI * 38.13547087613982) / SR;
    const alpha = Math.sin(w) / (2 * 0.5003270373238773);
    const c = Math.cos(w);
    const a0 = 1 + alpha;
    return [(1 + c) / 2 / a0, -(1 + c) / a0, (1 + c) / 2 / a0, (-2 * c) / a0, (1 - alpha) / a0];
  };
  return [shelf(), highpass()];
})();

/** One 100 ms block through both filters; `z` is their memory. Returns its energy. */
function weigh(buf, from, to, z) {
  const [[s0, s1, s2, s3, s4], [h0, h1, h2, h3, h4]] = K;
  let [x1, x2, y1, y2, z1, z2] = z;
  let sum = 0;
  for (let i = from; i < to; i++) {
    const x = buf[i];
    const y = s0 * x + s1 * x1 + s2 * x2 - s3 * y1 - s4 * y2 + HUSH;
    const out = h0 * y + h1 * y1 + h2 * y2 - h3 * z1 - h4 * z2 + HUSH;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    z2 = z1;
    z1 = out;
    sum += out * out;
  }
  z[0] = x1;
  z[1] = x2;
  z[2] = y1;
  z[3] = y2;
  z[4] = z1;
  z[5] = z2;
  return sum / (to - from);
}

/** Energy per 100 ms after K-weighting. */
function* weighted(buf) {
  const hop = Math.round(SR / 10);
  const out = new Float64Array(Math.floor(buf.length / hop));
  const memory = new Float64Array(6);
  for (let b = 0; b < out.length; b++) {
    out[b] = weigh(buf, b * hop, (b + 1) * hop, memory);
    if (b % 16 === 15) yield;
  }
  return out;
}

/** Integrated loudness, LUFS, with the standard's two gates. */
export function loudness(blocks) {
  const windows = [];
  for (let i = 0; i + 4 <= blocks.length; i++) windows.push((blocks[i] + blocks[i + 1] + blocks[i + 2] + blocks[i + 3]) / 4);
  const lufs = (p) => -0.691 + 10 * Math.log10(p + 1e-12);
  const mean = (list) => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);
  const loud = windows.filter((p) => lufs(p) > -70);
  const gate = lufs(mean(loud)) - 10;
  return lufs(mean(loud.filter((p) => lufs(p) > gate)));
}

// --- the whole song --------------------------------------------------------

// Seconds of the body played again after its end, so echoes carry over the join. Long
// enough for the slowest echo to have died away.
const EXTRA = [2.5, 5];

/**
 * Render a score to stems. Yields now and then so a caller can breathe.
 *
 * The layout is: intro, body, then the first few seconds of the body once more. A
 * player loops from the end of that repeat back to the same moment in the first
 * pass, by which point every echo is where it would have been anyway.
 *
 * @returns {{stems: Record<string, Float32Array>, sampleRate: number, loopStart: number, loopEnd: number, body: number, intro: number}}
 *   positions in samples
 */
export function* renderScore(score) {
  const bodyTicks = score.ticks - score.loopStart;
  const body = Math.round(bodyTicks * score.secondsPerTick * SR);
  const perTick = body / bodyTicks; // nudged so the loop is a whole number of samples
  const intro = Math.round(score.loopStart * perTick);
  const delay = Math.max(1, Math.round(score.beatTicks * (score.meter === '6/8' ? 2 / 3 : 0.75) * perTick));
  const extra = Math.min(body, Math.max(Math.round(EXTRA[0] * SR), Math.min(Math.round(EXTRA[1] * SR), delay * 6)));
  const length = intro + body + extra;
  const place = (t) => (t < score.loopStart ? Math.round(t * perTick) : intro + Math.round((t - score.loopStart) * perTick));

  const stems = Object.fromEntries(STEMS.map((s) => [s, new Float32Array(length)]));
  const rng = new Rng(`kit_${score.name}`);
  const kit = Object.fromEntries(Object.entries({ ...KITS[score.sounds.kit], ...ANY_KIT }).map(([role, names]) => [role, rng.choice(names)]));

  /** Every start position of an event: once, and again if the repeat reaches it. */
  const starts = (t) => {
    const at = place(t);
    return t >= score.loopStart && at - intro < extra ? [at, at + body] : [at];
  };

  let work = 0;
  for (const part of ['chords', 'bass', 'lead', 'counter']) {
    const v = part === 'bass' ? LOW[score.sounds.bass] : VOICE[score.sounds[part]];
    for (const n of score.parts[part]) {
      const held = Math.max(CONTROL, Math.round(n.d * perTick * (part === 'bass' || v.struck ? 1 : 0.94)));
      for (const at of starts(n.t)) {
        note(stems[part], at, v.struck ? Math.min(held, Math.round(v.ring * 4 * SR)) : held, n.m, n.v, v);
        work += held;
      }
      if (work > SLICE) { work = 0; yield; }
    }
    yield;
  }

  // each drum is synthesized the first time any song wants it; one at a time
  for (const what of new Set(score.parts.beat.map((h) => h.drum))) {
    drumSample(kit[what.startsWith('tom') ? 'tom' : what], TOM_RATE[what] ?? 1);
    yield;
  }
  for (const hit of score.parts.beat) {
    const role = hit.drum.startsWith('tom') ? 'tom' : hit.drum;
    const sample = drumSample(kit[role], TOM_RATE[hit.drum] ?? 1);
    const level = DRUM_LEVEL[hit.drum] * hit.v;
    for (const at of starts(hit.t)) {
      add(stems.beat, sample, at, level);
      work += sample.length;
    }
    if (work > 200000) { work = 0; yield; }
  }
  yield;

  const { space } = score.sounds;
  yield* echo(stems.lead, delay, 0.3 + 0.2 * space, 0.16 + 0.2 * space);
  yield* echo(stems.counter, delay, 0.35 + 0.2 * space, 0.2 + 0.25 * space);
  if (space >= 0.2) for (const part of ['lead', 'counter', 'chords']) yield* room(stems[part], space, 0.12 + 0.5 * space);
  if (space >= 0.5) yield* room(stems.beat, space, 0.2 * space);

  // Balance by ear, or the nearest thing to one: measured loudness per stem.
  const energy = {};
  const gains = {};
  for (const s of STEMS) {
    gains[s] = 0;
    if (!score.parts[s].length) continue;
    const blocks = yield* weighted(stems[s]);
    // a wall of saw chords covers a tune that thin pulses at the same loudness wouldn't
    const back = s === 'chords' && score.sounds.chords === 'saw' ? -2.5 : 0;
    gains[s] = 10 ** ((-20 + BALANCE[s] + back - loudness(blocks)) / 20);
    energy[s] = blocks.map((e) => e * gains[s] * gains[s]);
  }
  // The stems are different enough to add as powers. Then find the true peak of the sum.
  const total = new Float64Array(energy.chords.length);
  for (const e of Object.values(energy)) for (let b = 0; b < total.length; b++) total[b] += e[b];
  const wanted = 10 ** ((LOUDNESS - loudness(total)) / 20);
  for (const s of STEMS) yield* sliced(length, (from, to) => settle(stems[s], wanted * gains[s], CEILING[s], from, to));
  let peak = 1e-9;
  yield* sliced(length, (from, to) => { peak = Math.max(peak, loudest(stems, from, to)); });
  if (peak > 0.9) {
    for (const s of STEMS) yield* sliced(length, (from, to) => settle(stems[s], 0.9 / peak, Infinity, from, to));
  }

  return { stems, sampleRate: SR, intro, body, loopStart: intro + extra, loopEnd: intro + body + extra };
}

/** Highest sample in either channel of the mix, between two points. */
function loudest(stems, from, to) {
  const [left, right] = [0, 1].map((ch) => STEMS.map((s) => panGains(PAN[s])[ch]));
  const [l0, l1, l2, l3, l4] = left;
  const [r0, r1, r2, r3, r4] = right;
  const { chords, bass, lead, beat, counter } = stems;
  let peak = 0;
  for (let i = from; i < to; i++) {
    const l = Math.abs(chords[i] * l0 + bass[i] * l1 + lead[i] * l2 + beat[i] * l3 + counter[i] * l4);
    const r = Math.abs(chords[i] * r0 + bass[i] * r1 + lead[i] * r2 + beat[i] * r3 + counter[i] * r4);
    if (l > peak) peak = l;
    if (r > peak) peak = r;
  }
  return peak;
}

/** Set a level, bending anything above half the ceiling so that it never reaches it. */
function settle(buf, gain, ceiling, from, to) {
  const knee = ceiling / 2;
  for (let i = from; i < to; i++) {
    const x = buf[i] * gain;
    const over = Math.abs(x) - knee;
    // x / (1 + x) is a soft clip that costs a division instead of a tanh
    buf[i] = over <= 0 ? x : Math.sign(x) * (knee + over / (1 + over / knee));
  }
}

/** Equal-power gains for a mono source, matching Web Audio's StereoPannerNode. */
export function panGains(pan) {
  const x = ((pan + 1) / 2) * (Math.PI / 2);
  return [Math.cos(x), Math.sin(x)];
}

/** Drain a generator and return its value. */
export function run(generator) {
  let step = generator.next();
  while (!step.done) step = generator.next();
  return step.value;
}
