// crowd — many people at once, which is not the same as one person louder.
//
// `voice`, `person` and `footstep` are individuals. What makes a crowd is
// disagreement: thirty boots that all mean to land on the beat and miss it by a
// few hundredths of a second each, a dozen throats on slightly different notes
// that join in late. So everything here is built out of separate people with
// their own timing, and the size of the crowd is a number in the description.
//
// The marching, running, chanting and muttering are seamless loops (they say so).
// The cries, roars, gasps, applause and collapses happen once.

import { SR, Lfsr, square, triangle, noteOfHz, mixAt } from '../dsp.js';
import {
  TAU, Svf, airNoise, clamp01, glide, lap, master, masterLoop, msOf, noiseLap, scaleTo, secondsOf, secs, wrapAt,
} from '../shape.js';

// First three resonances of a shouting mouth, Hz.
const VOWELS = {
  ah: [780, 1200, 2550],
  oh: [540, 880, 2450],
  oo: [340, 820, 2300],
  eh: [580, 1750, 2550],
};

const SURFACES = ['gravel', 'dirt', 'stone', 'snow', 'timber'];

/** One variation. Returns Array<number> of samples in [-1,1]; sets rng.tags. */
export function gen(rng) {
  const out = build(rng);
  rng.tags.dur = secondsOf(out);
  rng.tags.ms = msOf(out);
  return out;
}

function build(rng) {
  const style = rng.choice([
    'march', 'march', 'march', 'march', 'run', 'run', 'cry', 'cry', 'cry', 'roar', 'roar', 'cheer', 'cheer',
    'collapse', 'collapse', 'applause', 'boo', 'gasp', 'chant', 'chant', 'murmur',
  ]);

  // Several throats through one shouting mouth. `bend(t)` is each voice's pitch
  // factor from the moment it joins; `from`/`to` are the vowels it moves between.
  const chorus = (dur, { count, hz, spread, bend, from, to = from, env, breath = 0.25, stagger = 0.05 }) => {
    const n = secs(dur);
    const mix = new Array(n).fill(0.0);
    for (let v = 0; v < count; v++) {
      const f0 = hz * Math.pow(2, rng.uniform(-spread, spread) / 12);
      const wobble = rng.uniform(4, 8);
      const depth = rng.uniform(0.004, 0.022);
      const late = rng.uniform(0, stagger);
      const level = rng.uniform(0.5, 1.0) / Math.sqrt(count);
      let phase = rng.random();
      // pitch and level move every 32 samples: a stadium is a lot of oscillators
      for (let i = secs(late); i < n; i += 32) {
        const t = i / SR - late;
        const step = (f0 * bend(t) * (1 + depth * Math.sin(TAU * wobble * t))) / SR;
        const gain = level * clamp01(t / 0.03);
        for (let j = i, end = Math.min(n, i + 32); j < end; j++) {
          phase += step;
          if (phase >= 1) phase -= 1;
          mix[j] += gain * (2 * phase - 1);
        }
      }
    }
    const nz = new Lfsr(rng, 1);
    const mouth = [new Svf(), new Svf(), new Svf()];
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      if (i % 32 === 0) {
        const x = clamp01(t / (dur * 0.5));
        for (let k = 0; k < 3; k++) mouth[k].set(VOWELS[from][k] + (VOWELS[to][k] - VOWELS[from][k]) * x, 3.2 + k);
      }
      const s = 1.5 * mix[i] + breath * nz.next();
      const y = mouth[0].tick(s).band + 0.75 * mouth[1].tick(s).band + 0.4 * mouth[2].tick(s).band;
      mix[i] = Math.tanh(1.9 * y) * env(t);
    }
    return mix;
  };

  // One boot landing. `soft` people are further away.
  const boot = (surface) => {
    const n = secs(surface === 'snow' ? 0.11 : 0.075);
    const thud = rng.uniform(95, 140);
    const wood = rng.uniform(170, 270);
    let top;
    if (surface === 'gravel') {
      const hz = rng.uniform(1500, 3600);
      const a = rng.uniform(0.004, 0.012);
      const b = a + rng.uniform(0.008, 0.02); // the crunch comes in two or three bites
      top = airNoise(rng, n, { type: 'band', hz, q: 1.2, env: (t) => Math.exp(-t / 0.006) + 0.8 * (t > a ? Math.exp(-(t - a) / 0.007) : 0) + 0.6 * (t > b ? Math.exp(-(t - b) / 0.01) : 0) });
    } else if (surface === 'snow') {
      const hz = rng.uniform(800, 1500);
      top = airNoise(rng, n, { type: 'band', hz: (t) => hz * (1 + 5 * t), q: 1.5, env: (t) => clamp01(t / 0.014) * Math.exp(-t / 0.026) });
    } else if (surface === 'stone') {
      top = airNoise(rng, n, { type: 'band', hz: rng.uniform(1300, 2700), q: 1.6, env: (t) => Math.exp(-t / 0.005) });
    } else {
      top = airNoise(rng, n, { hz: surface === 'timber' ? 1500 : rng.uniform(450, 950), env: (t) => Math.exp(-t / 0.012) });
    }
    scaleTo(top, surface === 'dirt' ? 0.75 : 0.65);
    const weight = surface === 'snow' ? 0.35 : surface === 'gravel' ? 0.5 : 0.8;
    let phase = 0.0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      phase += glide(thud, thud * 0.5, clamp01(t / 0.03)) / SR;
      top[i] += weight * triangle(phase) * Math.exp(-t / 0.015);
      if (surface === 'timber') top[i] += 0.55 * triangle(wood * t) * Math.exp(-t / 0.022);
    }
    return top;
  };

  /** Belts, buckles, blades: a scatter of tiny bright ticks. */
  const jingle = (hz) => {
    const n = secs(0.03);
    const out = new Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      out[i] = (square(hz * t, 0.5) + 0.6 * square(hz * 1.51 * t, 0.5)) * Math.exp(-t / 0.005);
    }
    return out;
  };

  /** Roughly bell-shaped, mean 0, most of it within ±1. */
  const miss = () => rng.random() + rng.random() + rng.random() - 1.5;

  if (style === 'march') {
    const spm = rng.randint(92, 138);
    const surface = rng.choice(SURFACES);
    const pairs = rng.randint(10, 34);
    const steps = rng.choice([2, 4]);
    const every = secs(60 / spm);
    const loose = rng.uniform(0.008, 0.026); // drill squad, or militia
    const gear = rng.random() < 0.5;
    const loop = new Array(every * steps).fill(0.0);
    const lead = secs(0.05); // the early boots land before the beat, not on the seam
    for (let s = 0; s < steps; s++) {
      const foot = s % 2 ? 0.86 : 1.0; // left, right
      for (let k = 0; k < pairs; k++) {
        wrapAt(loop, boot(surface), lead + s * every + miss() * loose * SR, foot * rng.uniform(0.25, 1.0));
      }
      if (gear) {
        for (let k = 0; k < 7; k++) {
          wrapAt(loop, jingle(rng.uniform(2600, 5200)), lead + (s + 0.5) * every + miss() * 0.05 * SR, rng.uniform(0.25, 0.6));
        }
      }
    }
    for (let i = 0; i < loop.length; i++) loop[i] = Math.tanh((1.6 * loop[i]) / Math.sqrt(pairs));
    rng.tags = { style, loop: true, spm: Math.round((60 * SR) / every), surface, pairs, gear, drill: loose < 0.015 ? 'tight' : 'loose' };
    return masterLoop(loop);
  }

  if (style === 'run') {
    const surface = rng.choice(SURFACES);
    const feet = rng.randint(34, 80);
    const dur = rng.uniform(0.8, 1.6);
    const pulse = rng.randint(3, 5); // a stampede still has a gait
    const n = secs(dur);
    const loop = new Array(n).fill(0.0);
    for (let k = 0; k < feet; k++) {
      const beat = (rng.randint(0, pulse - 1) + 0.24 * miss() * 2) / pulse;
      wrapAt(loop, boot(surface), beat * n, rng.uniform(0.3, 1.0));
    }
    for (let i = 0; i < n; i++) loop[i] = Math.tanh((2.6 * loop[i]) / Math.sqrt(feet / dur / 4));
    rng.tags = { style, loop: true, surface, feet, dur_s: Math.round(dur * 10) / 10 };
    return masterLoop(loop);
  }

  if (style === 'chant') {
    const bpm = rng.randint(66, 116);
    const beats = rng.choice([2, 3, 4]);
    const every = secs(60 / bpm);
    const n = every * beats;
    const loop = new Array(n).fill(0.0);
    const count = rng.randint(6, 12);
    const hz = rng.uniform(92, 150);
    const [word, from, to] = rng.choice([['hoo', 'oo', 'oo'], ['hoh', 'oo', 'oh'], ['hah', 'oh', 'ah'], ['heh', 'eh', 'eh']]);
    const rest = beats === 4 && rng.random() < 0.6; // stomp, stomp, stomp, breathe
    for (let b = 0; b < beats; b++) {
      const at = 200 + b * every;
      const last = b === beats - 1;
      if (!(rest && last)) {
        const len = Math.min(0.34, (every / SR) * rng.uniform(0.42, 0.6));
        const shout = chorus(len, {
          count, hz: hz * (last ? 1.12 : 1), spread: 1.6, from, to, breath: 0.5, stagger: 0.03,
          bend: (t) => 1 + 0.12 * Math.exp(-t / 0.03) - 0.18 * clamp01(t / len),
          env: (t) => clamp01(t / 0.012) * Math.pow(clamp01(1 - t / len), 0.7),
        });
        wrapAt(loop, scaleTo(shout, 0.85), at);
      }
      for (let k = 0; k < 12; k++) wrapAt(loop, boot('dirt'), at + (0.004 + 0.008 * miss()) * SR, rng.uniform(0.1, 0.24));
    }
    for (let i = 0; i < n; i++) loop[i] = Math.tanh(1.5 * loop[i]);
    rng.tags = { style, loop: true, bpm: Math.round((60 * SR) / every), beats, word, count, rest };
    return masterLoop(loop);
  }

  if (style === 'murmur') {
    // a full room: separate people saying separate nothings
    const talkers = rng.randint(5, 9);
    const n = secs(rng.uniform(1.6, 2.6));
    const loop = new Array(n).fill(0.0);
    for (let p = 0; p < talkers; p++) {
      const hz = rng.uniform(95, 230);
      const near = rng.uniform(0.35, 1.0);
      let at = rng.uniform(0, 0.2);
      while (at < n / SR - 0.05) {
        const len = rng.uniform(0.07, 0.19);
        const vowel = rng.choice(['ah', 'oh', 'oo', 'eh']);
        const lift = rng.uniform(0.88, 1.14);
        const said = chorus(len, {
          count: 1, hz: hz * lift, spread: 0, from: vowel, to: rng.choice(['ah', 'oh', 'eh']), breath: 0.18, stagger: 0,
          bend: (t) => 1 - 0.1 * clamp01(t / len), env: (t) => Math.sin(Math.PI * clamp01(t / len)),
        });
        wrapAt(loop, said, at * SR, near);
        at += len + (rng.random() < 0.2 ? rng.uniform(0.12, 0.4) : rng.uniform(0.0, 0.05));
      }
    }
    const room = noiseLap(rng, n);
    const f = new Svf(420, 0.7);
    const air = lap(n, (i) => f.tick(room[i]).low);
    for (let i = 0; i < n; i++) loop[i] = Math.tanh((1.7 * loop[i]) / Math.sqrt(talkers) + 0.3 * air[i]);
    rng.tags = { style, loop: true, talkers, dur_s: Math.round((n / SR) * 10) / 10 };
    return masterLoop(loop);
  }

  if (style === 'cry') {
    const count = rng.randint(7, 15);
    const hz = rng.uniform(125, 235);
    const dur = rng.uniform(0.7, 1.5);
    const [word, from, to] = rng.choice([['raah', 'ah', 'ah'], ['oorah', 'oo', 'ah'], ['yah', 'eh', 'ah'], ['hoo', 'oo', 'oh']]);
    const fall = rng.uniform(0.12, 0.35);
    const out = chorus(dur, {
      count, hz, spread: 2.6, from, to, breath: 0.4, stagger: rng.uniform(0.05, 0.16),
      // up into the shout, hold, and it sags as the breath runs out
      bend: (t) => (0.78 + 0.22 * clamp01(t / 0.12)) * (1 - fall * Math.pow(clamp01(t / dur), 2.4)),
      env: (t) => clamp01(t / 0.05) * Math.pow(clamp01((dur - t) / (dur * 0.45)), 0.8),
    });
    rng.tags = { style, count, word, note: noteOfHz(hz), sag: fall > 0.24 ? 'sagging hard' : 'held' };
    return master(out, { inMs: 2, outMs: 20 });
  }

  if (style === 'roar' || style === 'cheer') {
    const cheer = style === 'cheer';
    const dur = cheer ? rng.uniform(0.9, 1.7) : rng.uniform(1.6, 3.0);
    const rise = cheer ? rng.uniform(0.06, 0.16) : dur * rng.uniform(0.3, 0.55);
    const count = rng.randint(12, 20);
    const hz = rng.uniform(170, 290);
    const out = chorus(dur, {
      count, hz, spread: 5, from: cheer ? 'eh' : 'oh', to: 'ah', breath: cheer ? 0.7 : 1.0, stagger: cheer ? 0.12 : rise * 0.6,
      bend: (t) => 0.86 + 0.14 * clamp01(t / rise) - 0.1 * Math.pow(clamp01(t / dur), 3),
      env: (t) => (t < rise ? Math.pow(t / rise, cheer ? 0.8 : 1.3) : Math.pow(clamp01((dur - t) / (dur - rise)), 0.85)),
    });
    const whistles = rng.randint(0, cheer ? 3 : 4);
    for (let w = 0; w < whistles; w++) {
      const len = rng.uniform(0.16, 0.4);
      const f = rng.uniform(1700, 2900);
      const up = rng.uniform(1.15, 1.6);
      const n = secs(len);
      const tw = new Array(n);
      let phase = 0.0;
      for (let i = 0; i < n; i++) {
        const x = i / n;
        phase += (f * (x < 0.4 ? glide(1, up, x / 0.4) : glide(up, 0.8, (x - 0.4) / 0.6))) / SR;
        tw[i] = triangle(phase) * Math.sin(Math.PI * x);
      }
      mixAt(out, tw, secs(rng.uniform(rise * 0.4, Math.max(rise * 0.5, dur - len))), 0.24);
    }
    rng.tags = { style, count, whistles, rise_s: Math.round(rise * 100) / 100, note: noteOfHz(hz) };
    return master(out, { inMs: 3, outMs: 30 });
  }

  if (style === 'collapse') {
    const falls = rng.randint(4, 9);
    const span = rng.uniform(0.5, 1.2);
    const gear = rng.random() < 0.6;
    const out = [];
    for (let k = 0; k < falls; k++) {
      const at = span * (k / falls) + rng.uniform(0, span / falls);
      const len = rng.uniform(0.22, 0.42);
      const drop = rng.uniform(0.35, 0.6);
      const groan = chorus(len, {
        count: 1, hz: rng.uniform(105, 210), spread: 0, from: rng.choice(['ah', 'oh']), to: 'oo', breath: 0.35, stagger: 0,
        bend: (t) => 1 - drop * clamp01(t / len), env: (t) => clamp01(t / 0.015) * Math.pow(1 - clamp01(t / len), 0.8),
      });
      mixAt(out, scaleTo(groan, 1), secs(at), rng.uniform(0.4, 0.75));
      // then the body arrives
      const down = secs(at + len * rng.uniform(0.6, 0.95));
      const thump = airNoise(rng, secs(0.13), { hz: rng.uniform(260, 520), period: 2, env: (t) => Math.exp(-t / 0.028) });
      let phase = 0.0;
      for (let i = 0; i < thump.length; i++) {
        const t = i / SR;
        phase += glide(105, 46, clamp01(t / 0.07)) / SR;
        thump[i] = thump[i] + 0.9 * triangle(phase) * Math.exp(-t / 0.035);
      }
      mixAt(out, scaleTo(thump, 1), down, rng.uniform(0.6, 1.0));
      if (gear) for (let g = 0; g < 4; g++) mixAt(out, jingle(rng.uniform(1700, 3900)), down + secs(rng.uniform(0.0, 0.09)), rng.uniform(0.2, 0.42));
    }
    for (let i = 0; i < out.length; i++) out[i] = Math.tanh(1.3 * out[i]);
    rng.tags = { style, falls, gear };
    return master(out, { inMs: 1, outMs: 12 });
  }

  if (style === 'applause') {
    const dur = rng.uniform(1.3, 2.8);
    const claps = Math.round(dur * rng.uniform(55, 130));
    const swell = rng.uniform(0.12, 0.4);
    const out = new Array(secs(dur + 0.06)).fill(0.0);
    for (let k = 0; k < claps; k++) {
      const x = rng.random();
      const level = clamp01(x / swell) * Math.pow(1 - x, 0.75);
      const tau = rng.uniform(0.003, 0.008);
      const clap = airNoise(rng, secs(tau * 5), { type: 'band', hz: rng.uniform(850, 2300), q: 1.5, env: (t) => Math.exp(-t / tau) });
      mixAt(out, clap, secs(x * dur), level * rng.uniform(0.4, 1.0));
    }
    for (let i = 0; i < out.length; i++) out[i] = Math.tanh(1.8 * out[i]);
    rng.tags = { style, claps, swell: swell > 0.27 ? 'slow to build' : 'instant' };
    return master(out, { inMs: 1, outMs: 30 });
  }

  if (style === 'boo') {
    const count = rng.randint(9, 16);
    const hz = rng.uniform(98, 170);
    const dur = rng.uniform(1.0, 2.0);
    const out = chorus(dur, {
      count, hz, spread: 3.5, from: 'oo', breath: 0.22, stagger: 0.22,
      bend: (t) => 1.06 - 0.2 * clamp01(t / dur), env: (t) => clamp01(t / 0.12) * Math.pow(clamp01((dur - t) / (dur * 0.6)), 0.8),
    });
    rng.tags = { style, count, note: noteOfHz(hz) };
    return master(out, { inMs: 3, outMs: 30 });
  }

  // gasp: everyone breathing in at once, with a few voices caught in it
  const dur = rng.uniform(0.28, 0.6);
  const count = rng.randint(3, 8);
  const hz = rng.uniform(210, 380);
  const out = chorus(dur, {
    count, hz, spread: 4, from: 'oh', to: 'ah', breath: 1.9, stagger: 0.06,
    bend: (t) => 0.85 + 0.35 * clamp01(t / dur),
    env: (t) => Math.pow(clamp01(t / (dur * 0.35)), 1.2) * Math.pow(clamp01((dur - t) / (dur * 0.55)), 0.9),
  });
  rng.tags = { style: 'gasp', count, note: noteOfHz(hz) };
  return master(out, { inMs: 3, outMs: 12 });
}

const whistling = (k) => (k ? `, ${k} whistle${k === 1 ? '' : 's'}` : '');

/** Catalog blurb from the tags gen() recorded. */
export function describe(t) {
  const ground = { gravel: 'on gravel', dirt: 'on packed dirt', stone: 'on stone', snow: 'through snow', timber: 'over timber' }[t.surface];
  switch (t.style) {
    case 'march': return `marching column loop — ${t.pairs} pairs of boots ${ground} at ${t.spm} steps/min, ${t.drill} drill${t.gear ? ', gear jingling' : ''}, seamless`;
    case 'run': return `charging feet loop — ${t.feet} footfalls ${ground} in ${t.dur_s} s, seamless`;
    case 'chant': return `war chant loop — ${t.count} voices, "${t.word}" and a stomp at ${t.bpm} bpm, ${t.beats} beats${t.rest ? ' with a breath' : ''}, seamless`;
    case 'murmur': return `crowd murmur loop — ${t.talkers} people talking at once, ${t.dur_s} s, seamless`;
    case 'cry': return `battle cry — ${t.count} voices shouting "${t.word}" around ${t.note}, ${t.sag}, ${t.dur} s`;
    case 'roar': return `crowd roar swell — ${t.count} voices around ${t.note}, builds for ${t.rise_s} s of ${t.dur} s${whistling(t.whistles)}`;
    case 'cheer': return `crowd cheer — ${t.count} voices bursting out around ${t.note}, ${t.dur} s${whistling(t.whistles)}`;
    case 'collapse': return `ranks collapsing — ${t.falls} bodies down, groans and thuds${t.gear ? ', gear clattering' : ''}, ${t.dur} s`;
    case 'applause': return `applause — ${t.claps} claps, ${t.swell}, ${t.dur} s`;
    case 'boo': return `crowd booing — ${t.count} voices sinking from ${t.note}, ${t.dur} s`;
    default: return `crowd gasp — sharp breath in, ${t.count} voices caught near ${t.note}, ${t.ms} ms`;
  }
}

/** Short phrase for the README category table. */
export const character = 'marching columns, charges, battle cries, war chants, crowd roars, applause, ranks collapsing';
