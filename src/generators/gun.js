// gun — the discharge, not the impact. `hit` is something being struck and
// `laser` is something being energised; this is the ballistic half that was
// missing, plus the metalwork around it: the action cycling, the magazine going
// home, the pin falling on nothing, the brass landing afterwards.
//
// A shot is four layers, and a weapon is how much of each it gets:
//
//   snap    one bipolar edge a few samples wide — the supersonic crack
//   gas     noise behind a lowpass that slams shut — the muzzle blast
//   shove   a triangle that gets through a cycle or two — the kick in the chest
//   body    low noise under all of it — the weight, and why it isn't a kick drum
//
// all driven through tanh so they fuse into one event. A gunshot is noise with a
// shove in it; let the shove ring and it turns into an 808. What follows the shot
// is the place it was fired in: nothing (`dry`, short enough to retrigger at
// automatic fire rates), a small room, or an open-air slap-back.
//
// The minigun comes as three parts meant to be played in order — spin-up, a
// seamless firing loop, spin-down — and each one's description names the motor
// pitch it settles on, so a matching set can be picked by reading.

import { SR, Lfsr, square, triangle, sawtooth, mixAt } from '../dsp.js';
import {
  TAU, Svf, airNoise, clamp01, fit, glide, lap, master, masterLoop, msOf, noiseLap, scaleTo, secondsOf, secs, wrapAt,
} from '../shape.js';

const STYLES = [
  'rifle', 'rifle', 'rifle', 'pistol', 'pistol', 'pistol', 'shotgun', 'shotgun', 'smg', 'smg',
  'cannon', 'cannon', 'suppressed', 'suppressed', 'spinup', 'minigun', 'minigun', 'spindown',
  'bolt', 'reload', 'dry', 'ricochet', 'ricochet', 'casing',
];

// [low, high] ranges per weapon. Taus are seconds; everything else is Hz or gain.
const WEAPONS = {
  rifle: {
    snapMs: [0.18, 0.4], snap: [0.9, 1.6], gasHz: [6800, 10000], gasTo: [1100, 2600], gasTau: [0.017, 0.032],
    shoveHz: [220, 380], shoveTo: [60, 100], shoveTau: [0.007, 0.013], shove: [0.5, 0.95],
    bodyHz: [130, 280], bodyTau: [0.022, 0.045], body: [0.35, 0.7], drive: [1.8, 3.2], period: [1, 1],
  },
  pistol: {
    snapMs: [0.18, 0.32], snap: [0.4, 0.9], gasHz: [4800, 8800], gasTo: [900, 2000], gasTau: [0.01, 0.019],
    shoveHz: [300, 520], shoveTo: [110, 180], shoveTau: [0.005, 0.01], shove: [0.5, 0.95],
    bodyHz: [220, 420], bodyTau: [0.012, 0.026], body: [0.3, 0.6], drive: [1.5, 2.8], period: [1, 2],
  },
  shotgun: {
    snapMs: [0.25, 0.5], snap: [0.3, 0.7], gasHz: [3400, 6200], gasTo: [450, 1000], gasTau: [0.045, 0.085],
    shoveHz: [150, 250], shoveTo: [42, 66], shoveTau: [0.018, 0.03], shove: [0.8, 1.3],
    bodyHz: [90, 180], bodyTau: [0.06, 0.12], body: [0.7, 1.1], drive: [2.0, 3.8], period: [1, 2],
  },
  cannon: {
    snapMs: [0.3, 0.6], snap: [0.4, 0.9], gasHz: [2300, 4400], gasTo: [260, 600], gasTau: [0.06, 0.12],
    shoveHz: [130, 210], shoveTo: [30, 48], shoveTau: [0.035, 0.06], shove: [1.1, 1.7],
    bodyHz: [60, 125], bodyTau: [0.14, 0.26], body: [0.9, 1.5], drive: [2.2, 4.2], period: [1, 3],
  },
};

/** One variation. Returns Array<number> of samples in [-1,1]; sets rng.tags. */
export function gen(rng) {
  const out = build(rng);
  rng.tags.dur = secondsOf(out);
  rng.tags.ms = msOf(out);
  return out;
}

function build(rng) {
  const style = rng.choice(STYLES);

  const draw = (kind) => {
    const w = WEAPONS[kind];
    const p = {};
    for (const key of Object.keys(w)) {
      p[key] = key === 'period' ? rng.randint(w[key][0], w[key][1]) : rng.uniform(w[key][0], w[key][1]);
    }
    return p;
  };

  // One discharge from a drawn set of parameters, `len` seconds long.
  const shot = (p, len) => {
    const n = secs(len);
    const nz = new Lfsr(rng, p.period);
    const lp = new Svf();
    const deep = new Svf(p.bodyHz, 0.8);
    const deepGain = p.body * Math.sqrt(3000 / p.bodyHz); // a narrow band of noise is quiet; make it up
    const edge = Math.max(3, Math.round((p.snapMs / 1000) * SR));
    const out = new Array(n);
    let phase = 0.0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const air = nz.next();
      const snap = i < edge ? 1.0 : i < 2 * edge ? -1.0 : 0.0;
      lp.set(p.gasTo + (p.gasHz - p.gasTo) * Math.exp(-t / p.gasTau), 0.9);
      const gas = lp.tick(air).low * Math.exp(-t / p.gasTau);
      phase += (p.shoveTo + (p.shoveHz - p.shoveTo) * Math.exp(-t / p.shoveTau)) / SR;
      const shove = triangle(phase) * Math.exp(-t / p.shoveTau);
      const body = deep.tick(air).low * deepGain * Math.exp(-t / p.bodyTau);
      out[i] = Math.tanh(p.drive * (p.snap * snap + gas + p.shove * shove + body));
    }
    return out;
  };

  // A struck-metal click: a few inharmonic squares and a tick of noise.
  const clack = (hz, ms, gain = 1.0) => {
    const n = secs((ms * 5) / 1000);
    const nz = new Lfsr(rng, 1);
    const parts = [1.0, rng.uniform(1.42, 1.68), rng.uniform(2.2, 2.9)];
    const out = new Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      let s = 0.9 * nz.next() * Math.exp(-t / 0.0012);
      for (let k = 0; k < parts.length; k++) {
        const f = hz * parts[k];
        if (f < SR * 0.46) s += (0.5 / (k + 1)) * square(f * t, 0.5) * Math.exp((-t * 1000 * (1 + 0.6 * k)) / ms);
      }
      out[i] = Math.tanh(1.5 * s) * gain; // rounded off, or the first sample outshouts the ring
    }
    return out;
  };

  // Metal sliding on metal: a band of noise that rises or falls as it travels.
  const slide = (dur, from, to, gain) =>
    airNoise(rng, secs(dur), {
      type: 'band', q: 1.6, hz: (t) => glide(from, to, clamp01(t / dur)),
      env: (t) => gain * Math.sin(Math.PI * clamp01(t / dur)),
    });

  // The place: nothing, a small room, or open ground answering back.
  const place = (buf, where, p) => {
    if (where === 'dry') return 0;
    const room = where === 'room';
    const washTau = room ? rng.uniform(0.045, 0.09) : rng.uniform(0.1, 0.2);
    const washHz = room ? rng.uniform(1600, 3200) : rng.uniform(700, 1700);
    const wash = airNoise(rng, secs(washTau * 4), {
      hz: washHz, period: 1, env: (t) => clamp01(t / 0.006) * Math.exp(-t / washTau),
    });
    mixAt(buf, scaleTo(wash, room ? 0.36 : 0.34), 0);
    if (room) return 0;
    const delay = Math.max(rng.uniform(0.11, 0.26), 1.8 * Math.max(p.bodyTau, p.gasTau)); // clear of the shot, or it's just more shot
    const echoes = rng.randint(1, 3);
    for (let k = 1; k <= echoes; k++) {
      const dark = { ...p, snap: 0, drive: 1.2, gasHz: p.gasHz * Math.pow(0.42, k), gasTau: p.gasTau * (1 + 0.5 * k) };
      mixAt(buf, shot(dark, dark.gasTau * 5), secs(delay * k * rng.uniform(0.95, 1.05)), 0.55 * Math.pow(0.62, k - 1));
    }
    return Math.round(delay * 1000);
  };

  if (style === 'rifle' || style === 'pistol' || style === 'cannon') {
    const p = draw(style);
    const where = rng.choice(style === 'cannon' ? ['room', 'open', 'open'] : ['dry', 'dry', 'room', 'open']);
    const out = shot(p, Math.max(p.gasTau, p.bodyTau) * (where === 'dry' ? 3.1 : 4.5));
    const echo = place(out, where, p);
    rng.tags = {
      style, where, echo_ms: echo, snap_khz: Math.round(p.gasHz / 100) / 10, body_hz: Math.round(p.bodyHz),
      crack: p.snap * p.gasHz > (style === 'rifle' ? 10000 : 4200) ? 'sharp' : 'blunt',
    };
    return master(out, { inMs: 0, outMs: where === 'dry' ? 4 : 12 });
  }

  if (style === 'shotgun') {
    const p = draw('shotgun');
    const where = rng.choice(['dry', 'room', 'open']);
    const out = shot(p, Math.max(p.gasTau, p.bodyTau) * (where === 'dry' ? 3.1 : 4));
    const echo = place(out, where, p);
    const pump = rng.random() < 0.45;
    if (pump) {
      // the fore-end comes back and goes home: two slides, each ending on steel
      const hz = rng.uniform(900, 1700);
      let at = Math.max(out.length * 0.6, secs(rng.uniform(0.26, 0.4)));
      for (const [from, to, level] of [[1400, 2600, 0.5], [2600, 1500, 0.62]]) {
        const d = rng.uniform(0.045, 0.075);
        mixAt(out, slide(d, from, to, 0.55), Math.round(at));
        mixAt(out, clack(hz * (level > 0.55 ? 0.82 : 1), rng.uniform(5, 9)), Math.round(at + secs(d * 0.85)), level);
        at += secs(d + rng.uniform(0.05, 0.1));
      }
    }
    rng.tags = {
      style, where, echo_ms: echo, pump, body_hz: Math.round(p.bodyHz), bore: p.gasTau > 0.065 ? 'wide' : 'tight',
    };
    return master(out, { inMs: 0, outMs: 10 });
  }

  if (style === 'smg') {
    const rpm = rng.randint(62, 115) * 10;
    const rounds = rng.randint(3, 6);
    const base = draw('pistol');
    const gap = 60 / rpm;
    const out = [];
    for (let k = 0; k < rounds; k++) {
      // no two rounds leave the barrel alike, and the last one is heard decaying
      const p = { ...base, gasHz: base.gasHz * rng.uniform(0.9, 1.1), shoveHz: base.shoveHz * rng.uniform(0.94, 1.06) };
      const last = k === rounds - 1;
      const at = k === 0 ? 0 : secs(k * gap + rng.uniform(-0.0015, 0.0015));
      mixAt(out, shot(p, last ? 0.11 : Math.min(gap * 1.15, 0.09)), at, rng.uniform(0.86, 1.0));
    }
    rng.tags = { style, rpm, rounds, snap_khz: Math.round(base.gasHz / 100) / 10, body_hz: Math.round(base.bodyHz) };
    return master(out, { inMs: 0, outMs: 8 });
  }

  if (style === 'suppressed') {
    const hz = rng.uniform(1100, 2600);
    const tau = rng.uniform(0.012, 0.026);
    const lag = rng.uniform(0.026, 0.058);
    const out = airNoise(rng, secs(tau * 6), {
      type: 'band', q: 0.9, hz: (t) => glide(hz, hz * 0.45, clamp01(t / (tau * 3))),
      env: (t) => clamp01(t / 0.0022) * Math.exp(-t / tau),
    });
    scaleTo(out, 0.95);
    const thumpHz = rng.uniform(150, 260);
    let phase = 0.0;
    for (let i = 0; i < out.length; i++) {
      const t = i / SR;
      phase += glide(thumpHz, thumpHz * 0.5, clamp01(t / 0.04)) / SR;
      out[i] += 0.32 * triangle(phase) * clamp01(t / 0.001) * Math.exp(-t / 0.011);
    }
    // with the blast gone, the action is suddenly the loudest thing left
    const steel = rng.uniform(1500, 2900);
    mixAt(out, clack(steel, rng.uniform(4, 8)), secs(lag), rng.uniform(0.32, 0.55));
    rng.tags = { style, puff_hz: Math.round(hz), lag_ms: Math.round(lag * 1000), steel_hz: Math.round(steel) };
    return master(out, { inMs: 0.3, outMs: 8 });
  }

  // Barrels and motor, shared by the three minigun parts: a buzzing motor and
  // the air chopped up by six barrels going past.
  if (style === 'spinup' || style === 'spindown') {
    const up = style === 'spinup';
    const top = rng.uniform(210, 430);
    const low = rng.uniform(18, 34);
    const dur = up ? rng.uniform(0.5, 1.05) : rng.uniform(0.75, 1.5);
    const tau = dur * rng.uniform(0.24, 0.36);
    const n = secs(dur);
    const nz = new Lfsr(rng, 1);
    const lp = new Svf();
    const air = new Svf();
    const duty = rng.choice([0.25, 0.5]);
    const out = new Array(n);
    let phase = 0.0;
    let barrels = 0.0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const speed = up ? 1 - Math.exp(-t / tau) : Math.exp(-t / tau);
      const f = low + (top - low) * speed;
      phase += f / SR;
      barrels += f / 8 / SR;
      lp.set(200 + f * 9, 1.1);
      air.set(700 + 2600 * speed, 0.8);
      const motor = lp.tick(0.6 * sawtooth(phase) + 0.4 * square(phase * 2, duty)).low;
      const chop = 0.45 + 0.55 * triangle(barrels);
      const wind = air.tick(nz.next()).band * chop * speed;
      out[i] = (0.72 * motor + 0.6 * wind) * (0.25 + 0.75 * Math.sqrt(speed));
    }
    let ticks = 0;
    if (!up) {
      // the pawl becomes audible as the barrels coast: ticks that spread apart
      let at = dur * rng.uniform(0.42, 0.55);
      let gap = 0.035;
      while (at < dur - 0.02) {
        mixAt(out, clack(rng.uniform(1700, 2300), 3), secs(at), 0.3);
        at += gap;
        gap *= 1.22;
        ticks++;
      }
      out.length = n;
    }
    rng.tags = { style, motor_hz: Math.round(top), ticks };
    return master(out, up ? { inMs: 8, outMs: 10 } : { inMs: 4, outMs: 30 });
  }

  if (style === 'minigun') {
    const rounds = rng.randint(8, 16);
    const rps = rng.uniform(22, 50);
    const every = secs(1 / rps);
    const n = every * rounds;
    const loop = new Array(n).fill(0.0);
    const base = draw('pistol');
    base.gasTau = rng.uniform(0.007, 0.012);
    for (let k = 0; k < rounds; k++) {
      const p = { ...base, gasHz: base.gasHz * rng.uniform(0.82, 1.12), shoveHz: base.shoveHz * rng.uniform(0.92, 1.08) };
      wrapAt(loop, shot(p, (every / SR) * 1.6), k * every, rng.uniform(0.82, 1.0));
    }
    const motor = fit(rng.uniform(210, 430), n);
    const hiss = noiseLap(rng, n);
    const lp = new Svf(motor * 6, 1.0);
    const whine = lap(n, (i) => {
      const x = (motor * i) / SR;
      return lp.tick(0.5 * sawtooth(x) + 0.3 * square(2 * x, 0.25) + 0.25 * hiss[i]).low;
    });
    for (let i = 0; i < n; i++) loop[i] += 0.4 * whine[i];
    rng.tags = { style, loop: true, rpm: Math.round((60 * SR) / every / 10) * 10, rounds, motor_hz: Math.round(motor) };
    return masterLoop(loop);
  }

  if (style === 'bolt') {
    // handle up, bolt back, bolt home, handle down
    const steel = rng.uniform(1300, 2700);
    const pace = rng.uniform(0.75, 1.3);
    const out = clack(steel * 1.25, rng.uniform(3, 6), 0.55);
    let at = secs(0.06 * pace);
    const back = 0.06 * pace;
    mixAt(out, slide(back, 1100, 2600, 0.5), at);
    mixAt(out, clack(steel * 0.8, rng.uniform(6, 11)), at + secs(back * 0.9), 0.85);
    at += secs(back + rng.uniform(0.05, 0.11) * pace);
    const home = 0.05 * pace;
    mixAt(out, slide(home, 2700, 1200, 0.5), at);
    mixAt(out, clack(steel, rng.uniform(6, 11)), at + secs(home * 0.9), 1.0);
    at += secs(home + 0.055 * pace);
    mixAt(out, clack(steel * 1.12, rng.uniform(3, 6)), at, 0.6);
    rng.tags = { style, steel_hz: Math.round(steel), pace: pace < 0.95 ? 'quick' : pace > 1.15 ? 'unhurried' : 'steady' };
    return master(out, { inMs: 0, outMs: 8 });
  }

  if (style === 'reload') {
    const steel = rng.uniform(1000, 2200);
    const fumble = rng.uniform(0.18, 0.42);
    const out = clack(steel * 1.5, rng.uniform(3, 5), 0.5); // catch
    let at = secs(0.035);
    const drop = rng.uniform(0.07, 0.12);
    mixAt(out, slide(drop, 2200, 900, 0.4), at); // magazine out
    at += secs(drop + fumble);
    const seat = rng.uniform(0.05, 0.09);
    mixAt(out, slide(seat, 900, 2100, 0.4), at); // and a full one in
    at += secs(seat);
    const thunk = airNoise(rng, secs(0.06), { hz: 900, period: 2, env: (t) => Math.exp(-t / 0.012) });
    for (let i = 0; i < thunk.length; i++) {
      const t = i / SR;
      thunk[i] += 0.9 * triangle(glide(210, 95, clamp01(t / 0.03)) * t) * Math.exp(-t / 0.018);
    }
    mixAt(out, scaleTo(thunk, 1.0), at);
    mixAt(out, clack(steel, rng.uniform(5, 8)), at, 0.6);
    const racked = rng.random() < 0.7;
    if (racked) {
      at += secs(rng.uniform(0.13, 0.24));
      mixAt(out, slide(0.045, 1200, 2700, 0.4), at);
      mixAt(out, clack(steel * 0.85, rng.uniform(5, 9)), at + secs(0.04), 0.7);
      mixAt(out, clack(steel * 1.1, rng.uniform(5, 9)), at + secs(rng.uniform(0.1, 0.15)), 0.95);
    }
    rng.tags = { style, steel_hz: Math.round(steel), racked };
    return master(out, { inMs: 0, outMs: 8 });
  }

  if (style === 'dry') {
    // the pin falls on nothing: a click, and the spring still talking
    const hz = rng.uniform(1700, 4200);
    const spring = rng.uniform(420, 980);
    const ring = rng.uniform(0.006, 0.018);
    const out = clack(hz, rng.uniform(1.6, 3.4));
    const n = secs(ring * 4);
    const tail = new Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      tail[i] = 0.45 * triangle(spring * t) * clamp01(t / 0.001) * Math.exp(-t / ring);
    }
    mixAt(out, tail, secs(0.002));
    rng.tags = { style, click_hz: Math.round(hz), spring_hz: Math.round(spring) };
    return master(out, { inMs: 0, outMs: 4 });
  }

  if (style === 'ricochet') {
    // a spark, then the slug tumbling away: the whine falls and flutters
    const f0 = rng.uniform(2100, 4300);
    const f1 = f0 * rng.uniform(0.2, 0.42);
    const dur = rng.uniform(0.3, 0.75);
    const tumble = rng.uniform(22, 58);
    const depth = rng.uniform(0.25, 0.7);
    const wave = rng.choice(['tri', 'tri', 'square']);
    const n = secs(dur);
    const out = airNoise(rng, n, { type: 'high', hz: 2400, env: (t) => 0.9 * Math.exp(-t / 0.0045) });
    let phase = 0.0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const x = t / dur;
      const wobble = Math.sin(TAU * tumble * t * (1 - 0.35 * x));
      phase += (f1 + (f0 - f1) * Math.pow(1 - x, 1.7)) * (1 + 0.035 * wobble) / SR;
      const s = wave === 'tri' ? triangle(phase) : 0.7 * square(phase, 0.25);
      // the flutter eases off as it leaves, or the 16-step DAC would chop the tail into pieces
      const flutter = 1 - depth * (1 - x) * (0.5 + 0.5 * wobble);
      out[i] += 0.8 * s * flutter * clamp01(t / 0.004) * (Math.exp(-1.5 * x) - 0.1 * x);
    }
    rng.tags = { style, from_hz: Math.round(f0), to_hz: Math.round(f1), tumble_hz: Math.round(tumble) };
    return master(out, { inMs: 0, outMs: 14 });
  }

  // casing — brass on the deck, each bounce sooner and softer than the last
  const floor = rng.choice(['stone', 'steel', 'wood']);
  const brass = rng.uniform(2900, 5200);
  const bounces = rng.randint(2, 5);
  const ringMs = floor === 'wood' ? rng.uniform(4, 8) : rng.uniform(9, 22);
  const out = [];
  let at = 0;
  let gap = rng.uniform(0.09, 0.17);
  for (let k = 0; k < bounces; k++) {
    const level = Math.pow(0.68, k);
    mixAt(out, clack(brass * rng.uniform(0.94, 1.08), ringMs), secs(at), level);
    if (floor !== 'steel') {
      const knock = floor === 'wood' ? 420 : 900;
      const n = secs(0.03);
      const body = new Array(n);
      for (let i = 0; i < n; i++) body[i] = triangle((knock * i) / SR) * Math.exp(-i / SR / 0.006);
      mixAt(out, body, secs(at), (floor === 'wood' ? 0.7 : 0.35) * level);
    }
    at += gap;
    gap *= rng.uniform(0.5, 0.72);
  }
  rng.tags = { style: 'casing', floor, bounces, ring_hz: Math.round(brass) };
  return master(out, { inMs: 0, outMs: 6 });
}

const PLACES = {
  dry: (t) => `dry, ${t.ms} ms`,
  room: () => 'small-room tail',
  open: (t) => `open-air echo at ${t.echo_ms} ms`,
};

/** Catalog blurb from the tags gen() recorded. */
export function describe(t) {
  switch (t.style) {
    case 'rifle': return `rifle crack — ${t.crack} ${t.snap_khz} kHz snap over a ${t.body_hz} Hz body, ${PLACES[t.where](t)}`;
    case 'pistol': return `pistol pop — ${t.crack} ${t.snap_khz} kHz snap over a ${t.body_hz} Hz body, ${PLACES[t.where](t)}`;
    case 'cannon': return `heavy cannon shot — ${t.crack} muzzle, ${t.body_hz} Hz boom, ${PLACES[t.where](t)}`;
    case 'shotgun': return `shotgun blast — ${t.bore} spread, ${t.body_hz} Hz boom, ${PLACES[t.where](t)}${t.pump ? ', then the pump' : ''}`;
    case 'smg': return `SMG burst — ${t.rounds} rounds at ${t.rpm} rpm, ${t.snap_khz} kHz snap over a ${t.body_hz} Hz body`;
    case 'suppressed': return `suppressed shot — ${t.puff_hz} Hz puff, action clacks ${t.lag_ms} ms behind`;
    case 'spinup': return `minigun spin-up — motor climbs to ${t.motor_hz} Hz over ${t.dur} s`;
    case 'minigun': return `minigun loop — ${t.rpm} rpm, ${t.rounds} rounds a lap, ${t.motor_hz} Hz motor, seamless`;
    case 'spindown': return `minigun spin-down — motor falls from ${t.motor_hz} Hz over ${t.dur} s, ${t.ticks} pawl ticks`;
    case 'bolt': return `bolt-action cycle — ${t.pace} back and home, ${t.steel_hz} Hz steel, ${t.ms} ms`;
    case 'reload': return `magazine reload — out, in${t.racked ? ' and racked' : ''}, ${t.steel_hz} Hz steel, ${t.dur} s`;
    case 'dry': return `dry click on empty — ${t.click_hz} Hz pin, ${t.spring_hz} Hz spring, ${t.ms} ms`;
    case 'ricochet': return `ricochet — whine falls ${t.from_hz} to ${t.to_hz} Hz with a ${t.tumble_hz} Hz tumble, ${t.dur} s`;
    default: return `shell casing — ${t.bounces} bounces on ${t.floor}, ${t.ring_hz} Hz brass`;
  }
}

/** Short phrase for the README category table. */
export const character = 'rifle cracks, pistols, shotguns, SMG bursts, minigun loops, reloads, dry clicks, ricochets';
