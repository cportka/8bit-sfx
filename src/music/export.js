// Songs as files: a WAV any engine or editor can loop, and a MIDI file with the
// notes on separate tracks, for finishing the song in something else.

import { PAN, STEMS, panGains } from './synth.js';
import { PPQ } from './compose.js';

/** Fold stems to stereo. Indexes past the loop end carry on from the loop start. */
function mixer(rendered, gains = {}) {
  const parts = STEMS.map((s) => {
    const [l, r] = panGains(PAN[s]);
    const g = gains[s] ?? 1;
    return { data: rendered.stems[s], l: l * g, r: r * g };
  }).filter((p) => p.l || p.r);
  const { loopStart, loopEnd } = rendered;
  const span = loopEnd - loopStart;
  return (channel, i) => {
    if (i < 0) return 0;
    const at = i < loopEnd ? i : loopStart + ((i - loopEnd) % span);
    let sum = 0;
    for (const p of parts) sum += p.data[at] * (channel ? p.r : p.l);
    return sum;
  };
}

/** Stereo floats for the first `length` samples of a song played on a loop. */
export function mixdown(rendered, length = rendered.loopEnd, gains) {
  const mix = mixer(rendered, gains);
  const left = new Float32Array(length);
  const right = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    left[i] = mix(0, i);
    right[i] = mix(1, i);
  }
  return { left, right };
}

// Doubling the sample rate: every second output sample is the input, the ones between
// come from this windowed sinc.
const HALF = 16;
const TAPS = Float64Array.from({ length: HALF }, (_, k) => {
  const x = k + 0.5;
  return (Math.sin(Math.PI * x) / (Math.PI * x)) * (0.5 + 0.5 * Math.cos((Math.PI * x) / HALF));
});

/** 16-bit stereo WAV. `loop` adds the sampler chunk game engines and samplers read. */
export function encodeSong(rendered, { loops = 0, fade = 4, gains } = {}) {
  const { sampleRate, loopStart, loopEnd, intro, body } = rendered;
  const mix = mixer(rendered, gains);
  const looping = !loops;
  // Without `loops`, the file is one intro and one lap, marked so it can repeat.
  const length = looping ? loopEnd : intro + body * loops + Math.round(fade * sampleRate);
  const fadeFrom = looping ? Infinity : intro + body * loops;
  const rate = sampleRate * 2;
  const frames = length * 2;
  const smpl = looping ? 68 : 0;
  const bytes = new Uint8Array(44 + frames * 4 + smpl);
  const view = new DataView(bytes.buffer);
  const text = (at, s) => { for (let i = 0; i < s.length; i++) bytes[at + i] = s.charCodeAt(i); };
  text(0, 'RIFF');
  view.setUint32(4, bytes.length - 8, true);
  text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 2, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 4, true);
  view.setUint16(32, 4, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, frames * 4, true);
  const put = (at, v) => view.setInt16(at, Math.max(-32768, Math.min(32767, Math.round(v * 32767))), true);

  for (let channel = 0; channel < 2; channel++) {
    // a sliding window of input, so the mix is computed once per sample
    const size = HALF * 2;
    const window = new Float64Array(size);
    for (let k = 0; k < size; k++) window[k] = mix(channel, k - HALF + 1);
    let head = 0;
    for (let i = 0; i < length; i++) {
      const at = (k) => window[(head + k) % size];
      let between = 0;
      for (let k = 0; k < HALF; k++) between += TAPS[k] * (at(HALF - 1 - k) + at(HALF + k));
      const level = i < fadeFrom ? 1 : Math.max(0, 1 - (i - fadeFrom) / (length - fadeFrom)) ** 2;
      put(44 + i * 8 + channel * 2, at(HALF - 1) * level);
      put(48 + i * 8 + channel * 2, between * level);
      window[head] = mix(channel, i + HALF + 1);
      head = (head + 1) % size;
    }
  }

  if (looping) {
    const at = 44 + frames * 4;
    text(at, 'smpl');
    view.setUint32(at + 4, 60, true);
    view.setUint32(at + 16, Math.round(1e9 / rate), true);
    view.setUint32(at + 20, 60, true); // middle C, as good as any
    view.setUint32(at + 36, 1, true); // one loop
    view.setUint32(at + 52, loopStart * 2, true);
    view.setUint32(at + 56, loopEnd * 2 - 1, true); // inclusive
  }
  return bytes;
}

// General MIDI stand-ins, so the file makes sense before anyone chooses sounds.
const PROGRAM = {
  pulse12: 80, pulse25: 80, pulse50: 80, saw: 81, tri: 79, reed: 68, organ: 19, pad: 89, pluck: 45, bell: 10,
};
const LOW_PROGRAM = { tri: 38, saw: 39, pulse25: 38, organ: 19 };
const DRUM_NOTE = {
  kick: 36, snare: 38, rim: 37, hat: 42, open: 46, crash: 49, shaker: 82, tambourine: 54, block: 76, conga: 63,
  tom: 45, tomHigh: 50, tomMid: 47, tomLow: 45,
};

/** A format 1 MIDI file: tempo and markers, then a track per part. */
export function encodeMidi(score, { loops = 1 } = {}) {
  // Fast styles are written at half speed; on paper they should read at the tempo you'd tap.
  const stretch = score.fast ? 2 : 1;
  const quarters = score.meter === '6/8' ? score.bpm * 1.5 : score.bpm;
  const bodyTicks = score.ticks - score.loopStart;
  const [beats, unit] = score.meter.split('/').map(Number);

  const varint = (n) => {
    const out = [n & 127];
    for (n >>= 7; n > 0; n >>= 7) out.unshift((n & 127) | 128);
    return out;
  };
  const ascii = (s) => [...s].map((c) => c.charCodeAt(0) & 127);
  const meta = (type, data) => [0xff, type, ...varint(data.length), ...data];
  const chunk = (events) => {
    events.sort((a, b) => a.t - b.t || a.order - b.order);
    const bytes = [];
    let last = 0;
    for (const { t, data } of events) {
      const at = Math.round(t * stretch);
      bytes.push(...varint(at - last), ...data);
      last = at;
    }
    bytes.push(0, ...meta(0x2f, []));
    const n = bytes.length;
    return [...ascii('MTrk'), (n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255, ...bytes];
  };
  /** Every time an event sounds, with the body repeated `loops` times. */
  const laps = (t) => (t < score.loopStart ? [t] : Array.from({ length: loops }, (_, k) => t + k * bodyTicks));

  const micros = Math.round(60e6 / quarters);
  const head = [
    { t: 0, order: 0, data: meta(3, ascii(score.name)) },
    { t: 0, order: 1, data: meta(0x51, [(micros >> 16) & 255, (micros >> 8) & 255, micros & 255]) },
    { t: 0, order: 2, data: meta(0x58, [beats, Math.log2(unit), unit === 8 ? 36 : 24, 8]) },
    { t: 0, order: 2, data: meta(0x59, [score.signature & 255, ['major', 'lydian', 'mixolydian'].includes(score.mode) ? 0 : 1]) },
    { t: score.loopStart, order: 3, data: meta(6, ascii('loopStart')) },
    { t: score.ticks, order: 3, data: meta(6, ascii('loopEnd')) },
    ...score.sections.map((s) => ({ t: s.bar * score.barTicks, order: 4, data: meta(6, ascii(s.name)) })),
  ];
  const tracks = [chunk(head)];

  const parts = [['lead', 'Lead', 0], ['counter', 'Second voice', 1], ['chords', 'Chords', 2], ['bass', 'Bass', 3], ['beat', 'Drums', 9]];
  for (const [part, title, channel] of parts) {
    const list = score.parts[part];
    if (!list.length) continue;
    const events = [{ t: 0, order: 0, data: meta(3, ascii(title)) }];
    if (channel !== 9) {
      const program = part === 'bass' ? LOW_PROGRAM[score.sounds.bass] : PROGRAM[score.sounds[part]];
      events.push({ t: 0, order: 1, data: [0xc0 | channel, program] });
    }
    for (const n of list) {
      const key = channel === 9 ? DRUM_NOTE[n.drum] : n.m;
      const velocity = Math.max(1, Math.min(127, Math.round(n.v * 112)));
      for (const t of laps(n.t)) {
        events.push({ t, order: 3, data: [0x90 | channel, key, velocity] });
        // offs sort before ons at the same tick, or a repeated note would cancel itself
        events.push({ t: t + (n.d || PPQ / 4), order: 2, data: [0x80 | channel, key, 0] });
      }
    }
    tracks.push(chunk(events));
  }
  const n = tracks.length;
  return Uint8Array.from([...ascii('MThd'), 0, 0, 0, 6, 0, 1, 0, n, 0, PPQ, ...tracks.flat()]);
}
