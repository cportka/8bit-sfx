// smash — things coming apart. `hit` and `impact` are one body striking another;
// this is what the struck thing does next, plus the small dry pops that
// `explosion` (half a second and up) has no room for.
//
// Breaking is granular. One crack starts it, then a cloud of little resonant
// clicks follows, and the material is decided by what each click rings at and for
// how long: wood knocks low and stops dead, clay is higher, glass is highest and
// won't stop, stone doesn't ring at all. How the cloud thins out over time is what
// separates a crate bursting from a wall slumping.

import { SR, Lfsr, square, triangle, mixAt } from '../dsp.js';
import { Svf, airNoise, clamp01, glide, master, msOf, scaleTo, secondsOf, secs } from '../shape.js';

/** One variation. Returns Array<number> of samples in [-1,1]; sets rng.tags. */
export function gen(rng) {
  const out = build(rng);
  rng.tags.dur = secondsOf(out);
  rng.tags.ms = msOf(out);
  return out;
}

function build(rng) {
  const style = rng.choice([
    'crate', 'crate', 'crate', 'splinter', 'splinter', 'snap', 'pop', 'pop', 'pop', 'glass', 'glass',
    'pot', 'barrel', 'rubble', 'bones', 'scrap',
  ]);

  // One fragment: a click of noise ringing a small body.
  const shard = (hz, tau, noise = 0.8, wave = triangle) => {
    const n = secs(Math.min(0.4, tau * 5 + 0.004));
    const nz = new Lfsr(rng, 1);
    const f = new Svf(Math.min(hz * 1.6, 9000), 1.2);
    const over = rng.uniform(2.1, 2.9);
    const out = new Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      out[i] = noise * f.tick(nz.next()).band * Math.exp(-t / Math.min(0.003, tau))
        + (wave(hz * t) + (hz * over < 10000 ? 0.45 * wave(hz * over * t) : 0)) * Math.exp(-t / tau) * 0.6;
    }
    return out;
  };

  // Scatter `count` fragments over `span` seconds. bias > 1 crowds them to the front.
  const cloud = (dst, count, start, span, bias, make, level = 1.0) => {
    for (let k = 0; k < count; k++) {
      const x = Math.pow(rng.random(), bias);
      const size = rng.random();
      mixAt(dst, make(size, x), secs(start + span * x), level * (1 - 0.6 * x) * (0.35 + 0.65 * size * size));
    }
  };

  // The first blow: something hollow answering at two pitches at once, and the
  // crack of it giving way. It hardly bends — a box that swoops is a drum.
  const blow = (hz, tau, crackHz, crackTau, crack = 1.0) => {
    const n = secs(Math.max(tau, crackTau) * 5);
    const out = airNoise(rng, n, { hz: (t) => 500 + crackHz * Math.exp(-t / crackTau), q: 0.9, env: (t) => crack * Math.exp(-t / crackTau) });
    const second = rng.uniform(1.5, 1.9);
    let phase = 0.0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      phase += (hz * (1 + 0.25 * Math.exp(-t / 0.006))) / SR;
      const hollow = triangle(phase) * Math.exp(-t / tau) + 0.6 * triangle(phase * second) * Math.exp((-1.7 * t) / tau);
      out[i] = Math.tanh(1.7 * (out[i] + 0.6 * hollow));
    }
    return out;
  };

  if (style === 'crate') {
    const body = rng.uniform(150, 300);
    const planks = rng.randint(2, 5);
    const splinters = rng.randint(16, 42);
    const out = blow(body, rng.uniform(0.013, 0.026), rng.uniform(4200, 7800), rng.uniform(0.018, 0.034));
    const wood = rng.uniform(520, 1050);
    cloud(out, splinters, 0.004, rng.uniform(0.12, 0.24), 1.9, (size) => shard(wood * (2.4 - 1.5 * size), 0.0018 + 0.004 * size), 1.05);
    let at = rng.uniform(0.09, 0.16);
    for (let k = 0; k < planks; k++) {
      // boards landing: lower and rounder than the splinters
      mixAt(out, shard(wood * rng.uniform(0.34, 0.62), rng.uniform(0.01, 0.02), 0.5), secs(at), rng.uniform(0.5, 0.85) * Math.pow(0.88, k));
      at += rng.uniform(0.035, 0.11);
    }
    rng.tags = { style, body_hz: Math.round(body), splinters, planks };
    return master(out, { inMs: 0, outMs: 10 });
  }

  if (style === 'splinter') {
    // a crack, the grain tearing, and the last fibres letting go
    const wood = rng.uniform(700, 1700);
    const tear = rng.uniform(0.08, 0.24);
    const speeding = rng.random() < 0.5;
    const out = shard(wood * 0.7, rng.uniform(0.005, 0.01), 1.6);
    const fibres = rng.randint(18, 46);
    for (let k = 0; k < fibres; k++) {
      const x = (k + rng.random()) / fibres;
      const when = speeding ? Math.sqrt(x) : x * x;
      const lift = speeding ? 0.8 + 0.7 * x : 1.4 - 0.5 * x;
      mixAt(out, shard(wood * lift * rng.uniform(0.85, 1.2), rng.uniform(0.001, 0.003), 1.0), secs(0.012 + tear * when), rng.uniform(0.25, 0.7));
    }
    mixAt(out, shard(wood * 0.55, rng.uniform(0.008, 0.016), 1.3), secs(0.014 + tear * rng.uniform(0.98, 1.1)), 0.95);
    rng.tags = { style, wood_hz: Math.round(wood), fibres, motion: speeding ? 'tearing faster' : 'tearing slower' };
    return master(out, { inMs: 0, outMs: 6 });
  }

  if (style === 'snap') {
    // one dry stick
    const wood = rng.uniform(900, 2600);
    const out = shard(wood, rng.uniform(0.003, 0.008), 1.8);
    const second = rng.random() < 0.5;
    if (second) mixAt(out, shard(wood * rng.uniform(0.6, 0.85), rng.uniform(0.003, 0.007), 1.4), secs(rng.uniform(0.012, 0.04)), 0.7);
    rng.tags = { style, wood_hz: Math.round(wood), second };
    return master(out, { inMs: 0, outMs: 4 });
  }

  if (style === 'pop') {
    // explosion's own recipe — held noise, smoothed — with the fade turned up
    // until it fits between 0.15 and 0.3 seconds
    const dur = rng.uniform(0.172, 0.298);
    const n = secs(dur);
    const grit = rng.randint(1, 6);
    const nz = new Lfsr(rng, grit);
    const rate = rng.uniform(2.1, 2.6) / dur; // reaches the DAC's floor just as the time runs out
    const smooth = rng.uniform(0.25, 0.62);
    const thump = rng.uniform(0.0, 0.8);
    const hz = rng.uniform(70, 150);
    const out = new Array(n);
    let lp = 0.0;
    let phase = 0.0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      lp += (1 - smooth) * (nz.next() - lp);
      phase += glide(hz * 2.6, hz, clamp01(t / 0.03)) / SR;
      out[i] = Math.tanh(1.5 * (1.4 * lp + thump * triangle(phase) * Math.exp(-t * rate * 0.7))) * Math.exp(-rate * t);
    }
    rng.tags = { style, grit, thump_hz: thump > 0.25 ? Math.round(hz) : 0, tone: smooth > 0.45 ? 'dull' : 'bright' };
    return master(out, { inMs: 0, outMs: 8 });
  }

  if (style === 'glass' || style === 'pot') {
    const glass = style === 'glass';
    const pitch = glass ? rng.uniform(2600, 4600) : rng.uniform(950, 1900);
    const shards = glass ? rng.randint(22, 56) : rng.randint(12, 30);
    const span = glass ? rng.uniform(0.3, 0.8) : rng.uniform(0.18, 0.45);
    const ring = glass ? rng.uniform(0.018, 0.05) : rng.uniform(0.006, 0.014);
    const out = glass
      ? airNoise(rng, secs(0.06), { type: 'high', hz: 2600, env: (t) => 0.95 * Math.exp(-t / 0.009) })
      : blow(rng.uniform(260, 460), rng.uniform(0.01, 0.02), 5200, 0.01, 0.9);
    // the big pieces fall out first; the small ones ring higher and land later
    cloud(out, shards, 0.003, span, 1.6, (size, x) => shard(pitch * (1.9 - 1.1 * size) * (1 + 0.25 * x), ring * (0.4 + 0.8 * size), glass ? 0.5 : 0.9), glass ? 0.62 : 0.8);
    rng.tags = { style, pitch_hz: Math.round(pitch), shards, spill: span > (glass ? 0.55 : 0.32) ? 'long' : 'quick' };
    return master(out, { inMs: 0, outMs: 12 });
  }

  if (style === 'barrel') {
    const body = rng.uniform(95, 180);
    const staves = rng.randint(4, 9);
    const out = blow(body, rng.uniform(0.035, 0.06), rng.uniform(3000, 5500), rng.uniform(0.022, 0.036));
    const wood = rng.uniform(380, 760);
    cloud(out, rng.randint(10, 24), 0.004, 0.16, 1.7, (size) => shard(wood * (2.6 - 1.4 * size), 0.002 + 0.005 * size), 0.85);
    cloud(out, staves, 0.1, rng.uniform(0.25, 0.5), 1.1, () => shard(wood * rng.uniform(0.5, 0.9), rng.uniform(0.01, 0.022), 0.5), 0.9);
    // the iron hoop gets away and rings
    const hoop = rng.uniform(900, 1700);
    mixAt(out, shard(hoop, rng.uniform(0.05, 0.11), 0.3), secs(rng.uniform(0.03, 0.12)), 0.32);
    rng.tags = { style, body_hz: Math.round(body), staves, hoop_hz: Math.round(hoop) };
    return master(out, { inMs: 0, outMs: 12 });
  }

  if (style === 'rubble') {
    const stones = rng.randint(14, 34);
    const span = rng.uniform(0.35, 1.0);
    const weight = rng.uniform(260, 700);
    const lump = (size) => {
      const tau = 0.006 + 0.026 * size;
      const n = secs(tau * 5);
      const out = airNoise(rng, n, { hz: weight * (2.6 - 1.9 * size), q: 1.1, period: rng.randint(1, 4), env: (t) => clamp01(t / 0.0006) * Math.exp(-t / tau) });
      const knock = rng.uniform(70, 130);
      for (let i = 0; i < n; i++) out[i] += 0.7 * size * triangle((knock * i) / SR) * Math.exp(-i / SR / tau);
      return scaleTo(out, 1.0);
    };
    const out = lump(1);
    cloud(out, stones, 0.01, span, 1.25, (size) => lump(size), 0.95);
    rng.tags = { style, stones, weight: weight < 420 ? 'boulders' : weight > 580 ? 'gravel' : 'bricks' };
    return master(out, { inMs: 0, outMs: 16 });
  }

  if (style === 'bones') {
    const pitch = rng.uniform(620, 1500);
    const count = rng.randint(7, 18);
    const out = shard(pitch * 0.6, 0.014, 0.8);
    cloud(out, count, 0.02, rng.uniform(0.25, 0.65), 1.3, (size) => shard(pitch * (1.55 - 0.85 * size), 0.007 + 0.012 * size, 0.35), 1.0);
    rng.tags = { style, pitch_hz: Math.round(pitch), count: count + 1 };
    return master(out, { inMs: 0, outMs: 8 });
  }

  // scrap: a pile of sheet metal letting go
  const pitch = rng.uniform(260, 620);
  const pieces = rng.randint(6, 16);
  const tin = (x) => square(x, 0.5);
  const out = blow(pitch * 0.45, 0.022, 6500, 0.02, 0.9);
  cloud(out, pieces, 0.0, rng.uniform(0.2, 0.55), 1.3, (size) => shard(pitch * (3.4 - 2.2 * size), 0.02 + 0.07 * size, 0.9, tin), 0.5);
  rng.tags = { style: 'scrap', pitch_hz: Math.round(pitch), pieces };
  return master(out, { inMs: 0, outMs: 14 });
}

/** Catalog blurb from the tags gen() recorded. */
export function describe(t) {
  switch (t.style) {
    case 'crate': return `crate burst — ${t.body_hz} Hz box, ${t.splinters} splinters, ${t.planks} planks landing, ${t.dur} s`;
    case 'splinter': return `plank splintering — ${t.wood_hz} Hz grain, ${t.fibres} fibres ${t.motion}, ${t.dur} s`;
    case 'snap': return `dry stick snap — ${t.wood_hz} Hz${t.second ? ', breaks twice' : ', clean break'}, ${t.ms} ms`;
    case 'pop': return `small dry explosion pop — grit ${t.grit}, ${t.tone}, ${t.thump_hz ? `${t.thump_hz} Hz thump` : 'no thump'}, ${t.ms} ms`;
    case 'glass': return `glass shatter — ${t.shards} shards around ${t.pitch_hz} Hz, ${t.spill} spill, ${t.dur} s`;
    case 'pot': return `clay pot breaking — ${t.shards} pieces around ${t.pitch_hz} Hz, ${t.spill} spill, ${t.dur} s`;
    case 'barrel': return `barrel burst — ${t.body_hz} Hz boom, ${t.staves} staves, ${t.hoop_hz} Hz iron hoop, ${t.dur} s`;
    case 'rubble': return `rubble collapse — ${t.stones} ${t.weight} tumbling over ${t.dur} s`;
    case 'bones': return `bones scattering — ${t.count} hollow knocks around ${t.pitch_hz} Hz, ${t.dur} s`;
    default: return `scrap metal crash — ${t.pieces} sheets ringing over ${t.pitch_hz} Hz, ${t.dur} s`;
  }
}

/** Short phrase for the README category table. */
export const character = 'crates bursting, planks splintering, glass, pots, barrels, rubble, bones, small dry pops';
