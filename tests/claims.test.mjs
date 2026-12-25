// People choose sounds from this library by reading descriptions, so the
// descriptions have to be true. These tests measure the finished audio and hold it
// to what the catalog says about it.
import test from 'node:test';
import assert from 'node:assert/strict';

import { render, loadManifest, SR } from '../src/index.js';

const manifest = await loadManifest();
const entries = manifest.effects.map((e) => ({ ...e, name: e.file.split('/').pop().replace(/\.wav$/, '') }));
const find = (category, phrase) => entries.filter((e) => e.category === category && phrase.test(e.description));
const number = (e, re) => Number(e.description.match(re)[1]);
const step = 1 / 7.5; // one level of the 16-step DAC

/** Smoothed loudness. */
function envelope(x, ms) {
  const k = Math.max(1, Math.round((SR * ms) / 1000));
  const out = new Float64Array(x.length);
  let sum = 0;
  for (let i = 0; i < x.length + k; i++) {
    if (i < x.length) sum += x[i] * x[i];
    if (i >= k) sum -= x[i - k] * x[i - k];
    const at = i - (k >> 1);
    if (at >= 0 && at < x.length) out[at] = Math.sqrt(Math.max(0, sum) / k);
  }
  return out;
}

/** How often a loop's loudness repeats, in Hz, searched within 20% of `expected`. */
function repeatRate(x, expected) {
  const e = envelope(x, 8);
  const mean = e.reduce((a, b) => a + b, 0) / e.length;
  const n = e.length;
  let best = { score: -Infinity, lag: 0 };
  for (let lag = Math.floor(SR / (expected * 1.2)); lag <= Math.ceil(SR / (expected * 0.8)); lag++) {
    let score = 0;
    for (let i = 0; i < n; i += 3) score += (e[i] - mean) * (e[(i + lag) % n] - mean);
    if (score > best.score) best = { score, lag };
  }
  return SR / best.lag;
}

/** The strongest pitch near `hz` in one stretch of audio. */
function pitchNear(x, hz, semitones) {
  let best = { power: -1, hz: 0 };
  for (let s = -semitones; s <= semitones; s += 0.1) {
    const f = hz * 2 ** (s / 12);
    let re = 0;
    let im = 0;
    for (let i = 0; i < x.length; i++) {
      const w = (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / x.length)) * x[i];
      re += w * Math.cos((2 * Math.PI * f * i) / SR);
      im += w * Math.sin((2 * Math.PI * f * i) / SR);
    }
    if (re * re + im * im > best.power) best = { power: re * re + im * im, hz: f };
  }
  return best.hz;
}

test('everything asked for in #8 can be found by reading', () => {
  const wanted = {
    gun: [/rifle crack/, /pistol pop/, /shotgun blast/, /SMG burst/, /minigun spin-up/, /minigun loop/, /minigun spin-down/,
      /bolt-action/, /reload/, /dry click on empty/, /suppressed shot/, /ricochet/, /shell casing/],
    zap: [/pew/, /plasma/, /pulse/],
    smash: [/crate burst/, /plank splintering/, /small dry explosion pop/],
    whoosh: [/pass-by whoosh/, /gate pass-through/],
    crowd: [/marching column loop/, /battle cry/, /crowd roar swell/, /ranks collapsing/],
    aura: [/shield hum/, /overheat whine/, /energy field/],
  };
  for (const [category, phrases] of Object.entries(wanted)) {
    for (const phrase of phrases) assert.ok(find(category, phrase).length >= 5, `${category}: too few matching ${phrase}`);
  }
});

test('zaps are short enough for a 75 ms trigger, and land on silence', () => {
  const zaps = entries.filter((e) => e.category === 'zap');
  for (const e of zaps) assert.ok(e.duration_s < 0.1, `${e.name} lasts ${e.duration_s}s`);
  assert.ok(zaps.filter((e) => e.duration_s <= 0.075).length >= 150);
  for (const e of zaps.filter((_, i) => i % 5 === 0)) {
    assert.ok(Math.abs(render(e.name).at(-1)) <= step + 0.01, `${e.name} is cut off, which clicks at automatic rates`);
  }
  const shots = find('gun', /^(rifle|pistol).*dry/);
  assert.ok(shots.filter((e) => e.duration_s <= 0.1).length >= 10, 'too few gunshots short enough for automatic fire');
});

test('small explosion pops fill the gap below half a second', () => {
  for (const e of find('smash', /explosion pop/)) {
    assert.ok(e.duration_s >= 0.15 && e.duration_s <= 0.3, `${e.name} lasts ${e.duration_s}s`);
  }
});

test('new one-shots are heard the moment they are played', () => {
  // a sound that starts under the quantizer's floor is a sound that arrives late
  for (const c of ['gun', 'zap', 'smash', 'whoosh', 'crowd']) {
    for (const e of entries.filter((x) => x.category === c && !x.loop).filter((_, i) => i % 6 === 0)) {
      const first = render(e.name).findIndex((v) => Math.abs(v) > 0.05);
      assert.ok(first >= 0 && first <= SR * 0.001, `${e.name}: silent for ${((first / SR) * 1000).toFixed(1)} ms`);
    }
  }
});

test('stated tempos are the tempos', () => {
  const claims = [
    ['crowd', /marching column/, /at (\d+) steps/, 60],
    ['gun', /minigun loop/, /(\d+) rpm/, 60],
    ['aura', /low-health/, /at (\d+) bpm/, 60],
  ];
  for (const [category, phrase, rate, per] of claims) {
    for (const e of find(category, phrase)) {
      const said = number(e, rate);
      const heard = repeatRate(render(e.name), said / per) * per;
      assert.ok(Math.abs(heard / said - 1) < 0.03, `${e.name} says ${said}, sounds like ${heard.toFixed(0)}`);
    }
  }
});

test('things that pass by drop in pitch by as much as they say', () => {
  for (const e of find('whoosh', /fletching whistle/)) {
    const x = render(e.name);
    const w = Math.round(SR * 0.05);
    const hz = number(e, /(\d+) Hz/);
    const drop = number(e, /drops (\d+) semi/);
    const heard = 12 * Math.log2(pitchNear(x.subarray(0, w), hz * 2 ** (drop / 24), 3) / pitchNear(x.subarray(-w), hz * 2 ** (-drop / 24), 3));
    assert.ok(Math.abs(heard - drop) < 1.6, `${e.name} says ${drop} semitones, sounds like ${heard.toFixed(1)}`);
  }
});

test('the catalog marks exactly the sounds that loop', () => {
  for (const e of entries) {
    if (!['gun', 'crowd', 'aura'].includes(e.category)) {
      assert.equal(e.loop, undefined, `${e.name} is not built to loop`);
    } else {
      assert.equal(e.loop === true, /loop/.test(e.description), `${e.name}: flag and description disagree`);
    }
  }
  assert.equal(entries.filter((e) => e.category === 'aura' && e.loop).length, 202, 'every aura loops');
});

/**
 * How much a loop's seam stands out: treble energy where the end meets the start,
 * against the loudest treble anywhere inside. A click is treble that belongs to
 * nothing else in the sound. 1 = no louder than the sound itself gets.
 */
function seam(x) {
  const n = x.length;
  const at = (i) => x[((i % n) + n) % n];
  const w = 24;
  const burst = (from) => {
    let e = 0;
    for (let i = from; i < from + w; i++) e += (at(i + 1) - 2 * at(i) + at(i - 1)) ** 2;
    return e;
  };
  let inside = 0;
  for (let i = w; i < n - 2 * w; i += 4) inside = Math.max(inside, burst(i));
  return burst(-w / 2) / inside;
}

test('loops have no seam', () => {
  const loops = entries.filter((e) => e.loop);
  for (const e of loops) {
    const s = seam(render(e.name));
    assert.ok(s <= 1.15, `${e.name} clicks when it comes round (${s.toFixed(2)})`);
  }
  // and the measurement would notice: the same hums, cut a little short
  const hums = find('aura', /shield hum/).slice(0, 20);
  const caught = hums.filter((e) => {
    const x = render(e.name);
    return seam(x.subarray(0, Math.round(x.length * 0.9))) > 1.15;
  });
  assert.ok(caught.length >= 10, `only ${caught.length} of ${hums.length} badly cut loops were noticed`);
});

test('peak and rms are what render() returns', () => {
  for (const e of entries.filter((_, i) => i % 97 === 0)) {
    const x = render(e.name);
    let peak = 0;
    let sum = 0;
    for (const v of x) {
      peak = Math.max(peak, Math.abs(v));
      sum += v * v;
    }
    assert.ok(Math.abs(e.peak - peak) < 0.001, `${e.name}: peak ${e.peak} vs ${peak}`);
    assert.ok(Math.abs(e.rms - Math.sqrt(sum / x.length)) < 0.001, `${e.name}: rms ${e.rms}`);
  }
});
