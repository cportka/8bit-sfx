// aura — what plays while something is *on*. The library had plenty of sounds for
// a shield going up; these are for the ten seconds it stays there.
//
// Every one is a seamless loop, and nothing in here is allowed to break that:
// oscillators complete whole cycles, wobbles complete whole wobbles, noise is
// filtered round the loop until the end meets the beginning, and grains that run
// past the end carry on at the start. Play them with `{ loop: true }`.
//
// They are beds, so they are built to be sat on: steady level, no melody, and a
// slow movement somewhere inside so the ear doesn't find the repeat.

import { SR, square, triangle, sawtooth, midi, noteName } from '../dsp.js';
import { TAU, Svf, airNoise, clamp01, fit, glide, lap, masterLoop, noiseLap, scaleTo, secs, wrapAt } from '../shape.js';

/** One variation. Returns Array<number> of samples in [-1,1]; sets rng.tags. */
export function gen(rng) {
  const style = rng.choice([
    'shield', 'shield', 'shield', 'overheat', 'overheat', 'field', 'field', 'engine', 'engine', 'engine',
    'thruster', 'thruster', 'charged', 'charged', 'magic', 'magic', 'toxic', 'burning', 'electric', 'electric',
    'danger', 'danger', 'portal', 'portal',
  ]);

  let n = secs(rng.uniform(0.9, 2.0));
  /** Phase of an oscillator making `cycles` whole turns per lap, wobbled if asked. */
  const turn = (cycles, i) => (cycles * i) / n;
  /** Whole cycles per lap nearest to a frequency. */
  const cyclesOf = (hz) => Math.max(1, Math.round((hz * n) / SR));
  /** 0..1 and back, `times` per lap. */
  const swell = (times, i, at = 0) => 0.5 - 0.5 * Math.cos(TAU * ((times * i) / n + at));
  const seconds = () => Math.round((n / SR) * 100) / 100;

  let out;
  let tags;

  if (style === 'shield') {
    // a fifth held under glass. Each note is doubled a beat or two away, and the
    // double is quieter: matched, they'd cancel, and a hum with holes in it is an alarm
    const m = rng.randint(38, 53);
    const root = cyclesOf(midi(m));
    const beat = rng.randint(1, 4);
    const other = beat + rng.randint(1, 3);
    const upper = rng.choice([3 / 2, 3 / 2, 2, 4 / 3]);
    const second = cyclesOf(midi(m) * upper);
    const glint = cyclesOf(midi(m) * rng.choice([6, 8, 9]));
    const breath = rng.randint(1, 3);
    const depth = rng.uniform(0.15, 0.45);
    const f = new Svf();
    const open = rng.uniform(500, 1500);
    const [a, b, c] = [rng.random(), rng.random(), rng.random()];
    out = lap(n, (i) => {
      const s = triangle(turn(root, i)) + 0.45 * triangle(turn(root + beat, i) + a)
        + 0.42 * square(turn(second, i) + b, 0.5) + 0.2 * square(turn(second + other, i) + c, 0.5);
      f.set(open * (1 + 0.8 * swell(breath, i)), 0.9);
      return f.tick(s).low * (1 - depth * swell(breath, i)) + 0.2 * triangle(turn(glint, i)) * swell(breath * 2, i, 0.3);
    });
    tags = { note: noteName(m), beats: Math.round((beat * SR * 10) / n) / 10, interval: upper === 2 ? 'octave' : upper === 1.5 ? 'fifth' : 'fourth' };
  } else if (style === 'overheat') {
    // something about to blow: a high whine that can't hold still, and steam
    const hz = rng.uniform(950, 2400);
    const whine = cyclesOf(hz);
    const shake = rng.randint(6, 16);
    const wide = rng.uniform(0.6, 2.4);
    const drift = rng.randint(1, 2);
    const steam = noiseLap(rng, n);
    const hiss = new Svf(rng.uniform(3200, 5600), 0.9);
    const gust = rng.uniform(0.35, 0.8);
    out = lap(n, (i) => {
      const p = turn(whine, i) + wide * Math.sin(TAU * turn(shake, i)) / 4 + 3 * Math.sin(TAU * turn(drift, i));
      return (0.6 * triangle(p) + 0.3 * triangle(p * 2 + 0.1)) * (0.75 + 0.25 * swell(shake, i))
        + gust * hiss.tick(steam[i]).high * (0.5 + 0.5 * swell(drift, i, 0.5));
    });
    tags = { hz: Math.round((whine * SR) / n), shake: Math.round((shake * SR * 10) / n) / 10, steam: gust > 0.58 ? 'heavy steam' : 'thin steam' };
  } else if (style === 'field') {
    // an energy barrier: a buzz with a filter prowling up and down it
    const m = rng.randint(29, 43);
    const root = cyclesOf(midi(m));
    const beat = rng.randint(1, 3);
    const prowl = rng.randint(1, 4);
    const low = rng.uniform(260, 520);
    const high = low * rng.uniform(3, 6);
    const f = new Svf();
    const q = rng.uniform(2.2, 5);
    const [a, b] = [rng.random(), rng.random()];
    out = lap(n, (i) => {
      const s = sawtooth(turn(root, i)) + 0.7 * sawtooth(turn(root + beat, i) + a) + 0.5 * square(turn(root * 2 + beat, i) + b, 0.25);
      f.set(glide(low, high, swell(prowl, i)), q);
      f.tick(s);
      return Math.tanh(0.9 * f.band + 0.4 * f.low);
    });
    tags = { note: noteName(m), low_hz: Math.round(low), high_hz: Math.round(high), prowl: Math.round((prowl * SR * 10) / n) / 10 };
  } else if (style === 'engine') {
    // every cylinder fires a little differently, and in the same order each time
    const cylinders = rng.choice([1, 2, 4, 6, 8]);
    const rpm = cylinders <= 2 ? rng.uniform(700, 2200) : rng.uniform(600, 3400);
    const firing = (rpm / 60) * (cylinders / 2); // four-stroke
    const every = secs(1 / firing);
    const rounds = Math.max(2, Math.round(1.1 / ((every * cylinders) / SR)));
    n = every * cylinders * rounds;
    out = new Array(n).fill(0.0);
    const bark = rng.uniform(320, 1100);
    const pitch = rng.uniform(58, 105);
    const quirks = Array.from({ length: cylinders }, () => ({ level: rng.uniform(0.55, 1.0), tone: rng.uniform(0.85, 1.2), late: rng.uniform(0, 0.12) }));
    for (let k = 0; k < cylinders * rounds; k++) {
      const { level, tone, late } = quirks[k % cylinders];
      const len = secs(Math.min(0.09, (every / SR) * 2.2));
      const tau = Math.min(0.02, (every / SR) * 0.55);
      const bang = airNoise(rng, len, { hz: bark * tone * 2, q: 1.3, period: 2, env: (t) => Math.exp(-t / tau) });
      for (let i = 0; i < len; i++) {
        const t = i / SR;
        bang[i] = 0.8 * bang[i] + triangle(pitch * tone * t * (1 + 0.7 * Math.exp(-t / 0.006))) * Math.exp(-t / (tau * 1.6));
      }
      wrapAt(out, bang, (k + late) * every, level);
    }
    const whirr = cyclesOf(firing * rng.randint(7, 13));
    const f = new Svf(bark * 3, 0.7);
    const mech = lap(n, (i) => f.tick(square(turn(whirr, i), 0.25)).low);
    for (let i = 0; i < n; i++) out[i] = Math.tanh(1.4 * out[i]) + 0.12 * mech[i];
    tags = { cylinders, rpm: Math.round((60 * SR * 2) / (every * cylinders) / 10) * 10, tone: bark < 580 ? 'throaty' : bark > 850 ? 'raspy' : 'even' };
  } else if (style === 'thruster') {
    const hz = rng.uniform(260, 900);
    const roar = noiseLap(rng, n, rng.randint(1, 3));
    const f = new Svf();
    const g = new Svf(hz * 4, 0.8);
    const flutter = rng.randint(14, 34);
    const surge = rng.randint(1, 3);
    const tone = cyclesOf(rng.uniform(45, 85));
    const depth = rng.uniform(0.15, 0.45);
    out = lap(n, (i) => {
      f.set(hz * (1 + 0.35 * swell(surge, i)), 1.0);
      return Math.tanh(2.6 * f.tick(roar[i]).low + 0.5 * g.tick(roar[i]).band + 0.35 * sawtooth(turn(tone, i))) * (1 - depth * swell(flutter, i));
    });
    tags = { hz: Math.round(hz), flutter: Math.round((flutter * SR) / n), size: hz < 450 ? 'heavy' : hz > 680 ? 'light' : 'steady' };
  } else if (style === 'charged') {
    // full charge, not yet let go: a stacked chord trembling on the edge
    const m = rng.randint(48, 62);
    const stack = rng.choice([[0, 7, 12], [0, 7, 14], [0, 12, 19], [0, 5, 10]]);
    const parts = stack.map((s) => ({ c: cyclesOf(midi(m + s)), at: rng.random() })); // started apart, or their peaks pile up
    const tremble = rng.randint(14, 34);
    const depth = rng.uniform(0.35, 0.75);
    const duty = rng.choice([0.125, 0.25, 0.5]);
    const f = new Svf(rng.uniform(1800, 4200), 1.4);
    out = lap(n, (i) => {
      let s = 0;
      for (const { c, at } of parts) s += square(turn(c, i) + at, duty) + 1 - 2 * duty;
      const held = Math.tanh(0.9 * f.tick(s).low);
      return held * (1 - depth * swell(tremble, i)) + 0.2 * triangle(turn(parts[0].c * 8, i)) * swell(tremble, i);
    });
    tags = { note: noteName(m), tremble: Math.round((tremble * SR) / n), stack: { 7: { 12: 'fifth and octave', 14: 'stacked fifths' }, 12: { 19: 'octave and fifth' }, 5: { 10: 'stacked fourths' } }[stack[1]][stack[2]] };
  } else if (style === 'magic') {
    // a chord that never quite sounds all at once, with sparks thrown off it
    n = secs(rng.uniform(1.5, 2.6));
    const m = rng.randint(60, 74);
    const [name, chord] = rng.choice([['major 7th', [0, 4, 7, 11, 16]], ['minor 9th', [0, 3, 7, 10, 14]], ['whole-tone', [0, 2, 4, 6, 10]], ['open fifths', [0, 7, 12, 14, 19]]]);
    const parts = chord.map((s) => ({ c: cyclesOf(midi(m + s)), times: rng.randint(1, 4), at: rng.random() }));
    out = lap(n, (i) => {
      let s = 0;
      for (const { c, times, at } of parts) s += triangle(turn(c, i) + at) * (0.12 + 0.88 * Math.pow(swell(times, i, at), 1.4));
      return Math.tanh(0.75 * s);
    });
    const sparks = rng.randint(6, 18);
    for (let k = 0; k < sparks; k++) {
      const hz = midi(m + 12 * rng.randint(1, 2) + rng.choice(chord));
      const len = secs(0.22);
      const ping = new Array(len);
      for (let i = 0; i < len; i++) ping[i] = triangle((hz * i) / SR) * clamp01(i / 20) * Math.exp(-i / SR / 0.05);
      wrapAt(out, ping, rng.random() * n, rng.uniform(0.3, 0.75));
    }
    tags = { note: noteName(m), name, sparks };
  } else if (style === 'toxic') {
    const bubbles = rng.randint(9, 26);
    const base = rng.uniform(160, 420);
    out = new Array(n).fill(0.0);
    for (let k = 0; k < bubbles; k++) {
      // a bubble rises in pitch as it shrinks, then it's gone
      const len = rng.uniform(0.035, 0.11);
      const f0 = base * rng.uniform(0.6, 2.0);
      const f1 = f0 * rng.uniform(1.6, 3.0);
      const m = secs(len);
      const blip = new Array(m);
      let phase = 0.0;
      for (let i = 0; i < m; i++) {
        const x = i / m;
        phase += glide(f0, f1, x * x) / SR;
        blip[i] = triangle(phase) * Math.sin(Math.PI * Math.pow(x, 0.6));
      }
      wrapAt(out, blip, ((k + rng.random()) / bubbles) * n, rng.uniform(0.4, 1.0));
    }
    const mud = noiseLap(rng, n, 5);
    const f = new Svf(base * 0.9, 1.6);
    const churn = rng.randint(2, 5);
    const bed = lap(n, (i) => f.tick(mud[i]).low * (0.4 + 0.6 * swell(churn, i)));
    for (let i = 0; i < n; i++) out[i] += 0.55 * bed[i];
    tags = { bubbles, hz: Math.round(base), body: base < 260 ? 'thick' : 'thin' };
  } else if (style === 'burning') {
    const flame = noiseLap(rng, n, 2);
    const hz = rng.uniform(380, 900);
    const f = new Svf(hz, 0.8);
    const lick = rng.randint(3, 7);
    const lean = rng.randint(1, 2);
    out = lap(n, (i) => 1.6 * f.tick(flame[i]).low * (0.45 + 0.35 * swell(lick, i) + 0.2 * swell(lean, i, 0.25)));
    const cracks = rng.randint(14, 46);
    for (let k = 0; k < cracks; k++) {
      const tau = rng.uniform(0.0006, 0.004);
      const crack = airNoise(rng, secs(tau * 6), { type: 'band', hz: rng.uniform(1400, 5200), q: 2, env: (t) => Math.exp(-t / tau) });
      wrapAt(out, scaleTo(crack, 1), rng.random() * n, rng.uniform(0.25, 1.0));
    }
    tags = { cracks, hz: Math.round(hz), body: hz < 560 ? 'low' : 'bright' };
  } else if (style === 'electric') {
    // a transformer with something loose in it
    const mains = rng.choice([50, 60, 100, 120]);
    const hum = cyclesOf(mains);
    const f = new Svf(rng.uniform(900, 2400), 1.8);
    out = lap(n, (i) => {
      const s = sawtooth(turn(hum, i)) + 0.7 * square(turn(hum * 2, i), 0.25) + 0.4 * square(turn(hum * 5, i), 0.5);
      f.tick(s);
      return 0.55 * f.low + 0.5 * f.band;
    });
    scaleTo(out, 0.5);
    const arcs = rng.randint(4, 14);
    for (let k = 0; k < arcs; k++) {
      const len = rng.uniform(0.02, 0.1);
      const buzz = rng.uniform(110, 260);
      const hz = rng.uniform(1900, 5200);
      const arc = airNoise(rng, secs(len), { type: 'band', hz, q: 1.3, env: (t) => (square(buzz * t, 0.45) > 0 ? 1 : 0.15) * Math.pow(clamp01(1 - t / len), 0.8) });
      wrapAt(out, scaleTo(arc, 1), rng.random() * n, rng.uniform(0.35, 0.95));
    }
    tags = { mains: Math.round((hum * SR) / n), arcs };
  } else if (style === 'danger') {
    // health is low: a pulse to panic by
    const bpm = rng.randint(76, 150);
    const heart = rng.random() < 0.55;
    const every = secs(60 / bpm);
    const beats = 2;
    n = every * beats;
    out = new Array(n).fill(0.0);
    const m = heart ? rng.randint(28, 38) : rng.randint(64, 79);
    const drop = rng.choice([3, 4, 5]);
    for (let b = 0; b < beats; b++) {
      const at = 60 + b * every;
      if (heart) {
        for (const [when, level, pitch] of [[0, 1.0, 1.0], [Math.min(0.17, (every / SR) * 0.3), 0.72, 1.22]]) {
          const len = secs(0.16);
          const thud = new Array(len);
          let phase = 0.0;
          for (let i = 0; i < len; i++) {
            const t = i / SR;
            phase += (midi(m) * pitch * (1 + 1.4 * Math.exp(-t / 0.012))) / SR;
            thud[i] = Math.tanh(2.2 * triangle(phase)) * clamp01(t / 0.004) * Math.exp(-t / 0.045);
          }
          wrapAt(out, thud, at + when * SR, level);
        }
      } else {
        const len = secs((every / SR) * 0.42);
        const beep = new Array(len);
        for (let i = 0; i < len; i++) {
          const t = i / SR;
          const x = i / len;
          beep[i] = (square(midi(m - (x > 0.5 ? drop : 0)) * t, 0.25) + 0.5) * clamp01(t / 0.003) * clamp01((1 - x) / 0.12);
        }
        wrapAt(out, beep, at, 0.8);
      }
    }
    tags = { kind: heart ? 'heartbeat' : 'two-note warning', bpm: Math.round((60 * SR) / every), note: noteName(m) };
  } else {
    // portal: a drone with the air going round it
    const m = rng.randint(33, 48);
    const root = cyclesOf(midi(m));
    const beat = rng.randint(1, 3);
    const spin = rng.randint(1, 5);
    const wind = noiseLap(rng, n);
    const f = new Svf();
    const g = new Svf();
    const low = rng.uniform(300, 600);
    const high = low * rng.uniform(4, 8);
    const [a, b] = [rng.random(), rng.random()];
    out = lap(n, (i) => {
      f.set(glide(low, high, swell(spin, i)), 2.6);
      g.set(glide(low * 1.5, high * 0.8, swell(spin, i, 0.5)), 1.4);
      const drone = sawtooth(turn(root, i)) + sawtooth(turn(root * 2 - beat, i) + a) + triangle(turn(root * 3 + beat, i) + b);
      return Math.tanh(1.1 * f.tick(wind[i]).band + 0.45 * g.tick(drone).low);
    });
    tags = { note: noteName(m), spin: Math.round((spin * SR * 100) / n) / 100, low_hz: Math.round(low), high_hz: Math.round(high) };
  }

  rng.tags = { style, loop: true, dur: seconds(), ...tags };
  return masterLoop(out);
}

/** Catalog blurb from the tags gen() recorded. */
export function describe(t) {
  const end = `${t.dur} s seamless loop`;
  switch (t.style) {
    case 'shield': return `shield hum — ${t.note} and its ${t.interval}, beating ${t.beats}/s, ${end}`;
    case 'overheat': return `overheat whine — ${t.hz} Hz shaking ${t.shake}/s, ${t.steam}, ${end}`;
    case 'field': return `energy field — ${t.note} buzz, filter prowling ${t.low_hz}-${t.high_hz} Hz at ${t.prowl}/s, ${end}`;
    case 'engine': return `engine running — ${t.tone} ${t.cylinders}-cylinder at ${t.rpm} rpm, ${end}`;
    case 'thruster': return `thruster burn — ${t.size} ${t.hz} Hz roar, ${t.flutter}/s flutter, ${end}`;
    case 'charged': return `fully charged — ${t.note} ${t.stack}, trembling ${t.tremble}/s, ${end}`;
    case 'magic': return `magic aura — ${t.note} ${t.name} shimmer, ${t.sparks} sparks, ${end}`;
    case 'toxic': return `toxic bubbling — ${t.bubbles} bubbles in ${t.body} ${t.hz} Hz slime, ${end}`;
    case 'burning': return `on fire — ${t.body} ${t.hz} Hz flame, ${t.cracks} crackles, ${end}`;
    case 'electric': return `electrified — ${t.mains} Hz buzz, ${t.arcs} arcs jumping, ${end}`;
    case 'danger': return `low-health ${t.kind} — ${t.note} at ${t.bpm} bpm, ${end}`;
    default: return `portal swirl — ${t.note} drone, air turning ${t.spin}/s through ${t.low_hz}-${t.high_hz} Hz, ${end}`;
  }
}

/** Short phrase for the README category table. */
export const character = 'seamless loops for while it lasts: shields, engines, overheating, magic, poison, low health';
