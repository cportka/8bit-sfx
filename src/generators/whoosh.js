// whoosh — air moving because something moved through it. Nothing here strikes
// anything; the sound is the approach, the closest moment, and the going away.
//
// The fly-bys are worked out rather than drawn: an object crosses in front of you
// at a set speed and distance, and its loudness and pitch at each instant follow
// from where it is. That is what makes the pitch sag at the right moment, and why
// the description can tell you by how many semitones. The rest (swings, swishes,
// dashes, spins) are noise pushed through a band that moves.

import { SR, square, triangle, sawtooth, midi, noteName, mixAt } from '../dsp.js';
import { TAU, Svf, airNoise, clamp01, glide, master, msOf, scaleTo, secondsOf, secs } from '../shape.js';

const SOUND_SPEED = 343;

/** One variation. Returns Array<number> of samples in [-1,1]; sets rng.tags. */
export function gen(rng) {
  const out = build(rng);
  rng.tags.dur = secondsOf(out);
  rng.tags.ms = msOf(out);
  return out;
}

function build(rng) {
  const style = rng.choice([
    'flyby', 'flyby', 'flyby', 'gate', 'gate', 'jet', 'arrow', 'arrow', 'swish', 'swish', 'swing', 'swing',
    'dash', 'spin', 'swipe',
  ]);

  // An object passing: loudness and pitch factor at time t, closest at `mid`.
  const passing = (speed, distance, mid) => (t) => {
    const along = speed * (t - mid);
    const range = Math.sqrt(distance * distance + along * along);
    return { near: distance / range, shift: SOUND_SPEED / (SOUND_SPEED + (speed * along) / range) };
  };

  // Noise in a moving band, plus a lowpassed bed under it for weight.
  const air = (dur, hz, q, env, bed = 0.35) => {
    const n = secs(dur);
    const out = scaleTo(airNoise(rng, n, { type: 'band', hz, q, env }), 1.0);
    if (bed) {
      const low = airNoise(rng, n, { hz: (t) => 0.55 * hz(t), env });
      mixAt(out, scaleTo(low, 1.0), 0, bed);
    }
    return out;
  };

  if (style === 'flyby' || style === 'gate' || style === 'jet' || style === 'arrow') {
    const speed = style === 'arrow' ? rng.uniform(45, 85) : style === 'jet' ? rng.uniform(70, 130) : rng.uniform(28, 85);
    const dur = style === 'arrow' ? rng.uniform(0.22, 0.42) : style === 'jet' ? rng.uniform(0.9, 1.7) : rng.uniform(0.38, 0.85);
    const mid = dur * rng.uniform(0.42, 0.55);
    // Distance is set from the length, so every pass has room to arrive and leave.
    const distance = speed * dur * (style === 'jet' ? rng.uniform(0.13, 0.2) : rng.uniform(0.09, 0.17));
    const at = passing(speed, distance, mid);
    const n = secs(dur);
    const edge = (t) => clamp01(t / 0.03) * clamp01((dur - t) / 0.05);

    let tone = 0;
    let voice;
    let level = 0.5;
    if (style === 'gate') {
      // a hoop of light: two notes a fifth or an octave apart, shimmering
      const m = rng.randint(67, 84);
      tone = m;
      const second = rng.choice([7, 12]);
      const shimmer = rng.uniform(9, 17);
      voice = (x, t) => (triangle(x) + 0.7 * triangle(x * Math.pow(2, second / 12) * 1.004)) * (0.72 + 0.28 * Math.sin(TAU * shimmer * t));
      level = 0.75;
    } else if (style === 'arrow') {
      // fletching: a thin whistle that flutters
      tone = rng.randint(88, 100);
      const flutter = rng.uniform(28, 60);
      voice = (x, t) => triangle(x) * (0.6 + 0.4 * Math.sin(TAU * flutter * t));
      level = rng.uniform(0.3, 0.6);
    } else if (style === 'jet') {
      tone = rng.randint(38, 52);
      voice = (x) => 0.6 * sawtooth(x) + 0.5 * sawtooth(x * 1.507) + 0.25 * square(x * 4.02, 0.25);
      level = 0.45;
    } else {
      tone = rng.randint(50, 69);
      const duty = rng.choice([0.25, 0.5]);
      voice = (x) => 0.6 * square(x, duty) + 0.5 * triangle(x * 0.5);
      level = rng.uniform(0.3, 0.65);
    }

    const hz = midi(tone);
    const centre = style === 'arrow' ? rng.uniform(2600, 4600) : style === 'jet' ? rng.uniform(700, 1500) : rng.uniform(900, 2400);
    const out = air(dur, (t) => centre * (0.45 + 0.75 * at(t).near) * at(t).shift, style === 'arrow' ? 1.6 : 0.8, (t) => Math.pow(at(t).near, 1.25) * edge(t), style === 'arrow' ? 0.0 : style === 'jet' ? 0.5 : 0.2);
    const dull = new Svf();
    let phase = 0.0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const { near, shift } = at(t);
      phase += (hz * shift) / SR;
      dull.set(Math.min(9000, hz * 3 + 5200 * near), 0.8); // distance takes the top off
      out[i] += level * dull.tick(voice(phase, t)).low * near * edge(t);
    }
    rng.tags = {
      // measured end to end, since a short clip never hears the whole fall
      style, drop: Math.round(12 * Math.log2(at(0).shift / at(dur).shift)), note: noteName(tone), hz: Math.round(hz), speed: Math.round(speed * 3.6),
      air: Math.round(centre),
    };
    return master(out, { inMs: 4, outMs: 14 });
  }

  if (style === 'swish' || style === 'swing' || style === 'swipe') {
    // one arm's arc: the band rises to the fastest point, then falls away
    const heavy = style === 'swing';
    const dur = heavy ? rng.uniform(0.24, 0.46) : style === 'swipe' ? rng.uniform(0.09, 0.17) : rng.uniform(0.12, 0.25);
    const low = heavy ? rng.uniform(180, 380) : rng.uniform(700, 1500);
    const top = low * (heavy ? rng.uniform(3.0, 5.5) : rng.uniform(2.4, 4.4));
    const apex = rng.uniform(0.42, 0.68);
    const end = rng.uniform(0.5, 1.0);
    const hz = (t) => {
      const x = clamp01(t / dur);
      return x < apex ? glide(low, top, Math.pow(x / apex, 1.4)) : glide(top, low * end, (x - apex) / (1 - apex));
    };
    const env = (t) => {
      const x = clamp01(t / dur);
      return x < apex ? Math.pow(x / apex, 1.8) : Math.pow(1 - (x - apex) / (1 - apex), 1.3);
    };
    const edge = !heavy && style === 'swish' && rng.random() < 0.4; // a blade sings on top
    const out = air(dur, hz, heavy ? 1.0 : 1.4, env, heavy ? 0.6 : 0.25);
    const ring = rng.uniform(2600, 4800);
    if (edge) for (let i = 0; i < out.length; i++) out[i] += 0.28 * triangle((ring * i) / SR) * env(i / SR);
    rng.tags = { style, low_hz: Math.round(low), top_hz: Math.round(top), edge, ring_hz: Math.round(ring) };
    return master(out, { inMs: 3, outMs: 8 });
  }

  if (style === 'dash') {
    // off the line: the rush climbs, then stops dead or trails off
    const dur = rng.uniform(0.2, 0.45);
    const from = rng.uniform(260, 600);
    const to = from * rng.uniform(6, 13);
    const cut = rng.random() < 0.5;
    const env = (t) => {
      const x = clamp01(t / dur);
      return cut ? Math.pow(x, 1.6) : Math.pow(clamp01(x / 0.35), 1.2) * Math.pow(1 - x, 1.1);
    };
    const out = air(dur, (t) => glide(from, to, Math.pow(clamp01(t / dur), 0.8)), 1.1, env, 0.4);
    const root = midi(rng.randint(45, 57));
    let phase = 0.0;
    for (let i = 0; i < out.length; i++) {
      const t = i / SR;
      phase += glide(root, root * 4, clamp01(t / dur)) / SR;
      out[i] += 0.3 * triangle(phase) * env(t);
    }
    rng.tags = { style, from_hz: Math.round(from), to_hz: Math.round(to), cut };
    return master(out, { inMs: 3, outMs: cut ? 5 : 10 });
  }

  // spin: something whirling — each turn brings it round past your ear
  const turns = rng.randint(2, 6);
  const rate = rng.uniform(5.5, 13);
  const dur = turns / rate;
  const centre = rng.uniform(700, 2100);
  const fading = rng.random() < 0.5; // thrown away, or coming back
  const near = (t) => 0.5 - 0.5 * Math.cos(TAU * rate * t);
  const level = (t) => (fading ? 1 - (0.75 * t) / dur : 0.25 + (0.75 * t) / dur);
  const out = air(dur, (t) => centre * (0.4 + 1.1 * near(t)), 1.3, (t) => (0.2 + 0.8 * Math.pow(near(t), 1.6)) * level(t), 0.4);
  rng.tags = { style: 'spin', turns, rate: Math.round(rate * 10) / 10, hz: Math.round(centre), fading };
  return master(out, { inMs: 5, outMs: 12 });
}

/** Catalog blurb from the tags gen() recorded. */
export function describe(t) {
  switch (t.style) {
    case 'flyby': return `pass-by whoosh — ${t.speed} km/h, pitch drops ${t.drop} semitones around ${t.note}, ${t.dur} s`;
    case 'gate': return `gate pass-through — shimmer at ${t.note} sagging ${t.drop} semitones as it goes by, ${t.dur} s`;
    case 'jet': return `jet pass-by — ${t.speed} km/h roar over ${t.note}, drops ${t.drop} semitones, ${t.dur} s`;
    case 'arrow': return `arrow fly-by — ${t.hz} Hz fletching whistle, drops ${t.drop} semitones, ${t.dur} s`;
    case 'swish': return `light swish — ${t.low_hz} to ${t.top_hz} Hz arc${t.edge ? `, blade ring at ${t.ring_hz} Hz` : ''}, ${t.ms} ms`;
    case 'swing': return `heavy swing — ${t.low_hz} to ${t.top_hz} Hz arc, ${t.ms} ms`;
    case 'swipe': return `quick UI swipe — ${t.low_hz} to ${t.top_hz} Hz, ${t.ms} ms`;
    case 'dash': return `speed dash — rush climbs ${t.from_hz} to ${t.to_hz} Hz, ${t.cut ? 'stops dead' : 'trails off'}, ${t.ms} ms`;
    default: return `spinning whoosh — ${t.turns} turns at ${t.rate}/s around ${t.hz} Hz, ${t.fading ? 'flying off' : 'coming back'}`;
  }
}

/** Short phrase for the README category table. */
export const character = 'doppler pass-bys, gate fly-throughs, arrows, sword swings, dashes, spins, swipes';
