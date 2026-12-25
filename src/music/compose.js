// From a name to a score: who plays what, when. No audio here — a score is a few
// kilobytes of notes, takes about a millisecond to write, and is what both the
// synthesizer and the MIDI export read.
//
// Time is in ticks, 96 to a quarter note. An eighth is 48, a sixteenth 24.

import { Rng } from '../dsp.js';
import { chordScale, fitTune, parseProgression, stepToMidi, voice } from './theory.js';
import { CELLS, LANDINGS, makeTheme } from './theme.js';
import { BASS, CHORDS, GROOVES, HARMONY, STYLES } from './styles.js';

export const PPQ = 96;
const EIGHTH = 48;
const SIXTEENTH = 24;
const BAR = { '4/4': 384, '3/4': 288, '6/8': 288 };
const BEAT = { '4/4': 96, '3/4': 96, '6/8': 144 };

const KEY_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const mod12 = (x) => ((x % 12) + 12) % 12;

/** Split and check a song name. The style must exist; the suffix can be anything. */
export function parseSong(name) {
  const cut = String(name).indexOf('_');
  const style = cut < 0 ? '' : name.slice(0, cut);
  let suffix = cut < 0 ? '' : name.slice(cut + 1);
  if (/^\d{1,2}$/.test(suffix)) suffix = suffix.padStart(3, '0'); // town_42 is town_042
  if (!Object.hasOwn(STYLES, style)) {
    throw new Error(`8bit-sfx/music: "${name}" isn't a song. Names look like town_042; styles are ${Object.keys(STYLES).join(', ')}`);
  }
  if (!suffix) throw new Error(`8bit-sfx/music: "${name}" needs something after the underscore, like ${style}_042`);
  return { style, suffix };
}

/** How long and how exposed a note is: 1 held on the downbeat, 0 passing by. */
function weight(at, length, meter) {
  const inBar = at % BAR[meter];
  const onBeat = inBar % BEAT[meter] === 0;
  const long = length >= BEAT[meter];
  if (onBeat) return long ? 1 : inBar === 0 ? 0.8 : 0.5;
  return long ? 0.7 : 0.08;
}

/**
 * The tune as the theme wants it, before any harmony: scale steps and durations for
 * an eight-bar section. `second` is the ornamented repeat, `middle` the other idea.
 */
function sketch(theme, meter, { middle = false } = {}) {
  const cells = (middle ? theme.middleCells : theme.cells).map((i) => CELLS[i]);
  const idea = middle ? theme.middle : theme.opening;
  const first = idea.slice(0, cells[0].n);
  const out = [];
  let at = 0;
  const play = (durations, steps, end = false) => {
    let k = 0;
    for (const d of durations) {
      const ticks = Math.abs(d) * EIGHTH;
      if (d > 0) {
        out.push({ t: at, d: ticks, step: steps[k], end: end && k === steps.length - 1 });
        k++;
      }
      at += ticks;
    }
  };
  // Bars of a phrase that settles: the first bar of the idea, then a landing.
  const settle = (lift, homes, landing) => {
    const steps = first.map((s) => s + lift);
    play(cells[0][meter], steps);
    const here = steps.at(-1);
    const home = homes.reduce((a, b) => (Math.abs(b - here) < Math.abs(a - here) ? b : a));
    const n = LANDINGS[landing].n;
    const approach = [];
    for (let k = n - 1; k > 0; k--) approach.push(home + theme.approach * k);
    play(LANDINGS[landing][meter], [...approach, home], true);
  };
  const state = (lift) => {
    play(cells[0][meter], first.map((s) => s + lift));
    play(cells[1][meter], idea.slice(cells[0].n).map((s) => s + lift));
  };

  if (middle) {
    state(0);
    state(theme.sequence);
    state(theme.sequence * 2);
    settle(theme.sequence, [1, 4, 8], theme.landings[0]); // hangs, so the tune can come back
  } else if (theme.plan === 'sentence') {
    state(0);
    state(theme.answer || theme.drive); // the same thing said a step away
    for (const k of [1, 2]) play(cells[0][meter], first.map((s) => s + theme.drive * k)); // then just its first bar, pushing
    settle(0, [0, 7], theme.landings[1]);
  } else {
    state(0);
    settle(theme.answer, [1, 4, 6, 8], theme.landings[0]); // asks
    state(0);
    settle(0, [0, 7], theme.landings[1]); // answers
  }
  return out;
}

/** Compose a song. The same name gives the same score, note for note. */
export function compose(song) {
  const { style, suffix } = parseSong(song);
  const name = `${style}_${suffix}`;
  const S = STYLES[style];
  const theme = makeTheme(suffix);
  const rng = new Rng(`song_${name}`);

  const mode = rng.choice(S.modes);
  const meter = rng.choice(S.meters);
  const range = meter === '4/4' && S.bpm4 ? S.bpm4 : S.bpm;
  const tapped = rng.randint(range[0], range[1]);
  // Fast styles are written at half speed, so a bar of theme covers two bars of drums.
  const bpm = S.fast ? tapped / 2 : tapped;
  const barTicks = BAR[meter];
  const secondsPerTick = 60 / bpm / BEAT[meter];

  const bank = HARMONY[typeof S.harmony === 'string' ? S.harmony : S.harmony[mode]];
  const pick = (list, table) => rng.choice(list.filter((k) => table[meter][k]));

  // The key: the theme's, at whatever octave puts the tune in a comfortable register.
  const tonic = 60 + (theme.tonic > 7 ? theme.tonic - 12 : theme.tonic);
  const low = 57;
  const high = 86;

  // --- harmony: try each progression against the theme and keep one of the best fits ---

  const sketches = { A: sketch(theme, meter), B: sketch(theme, meter, { middle: true }) };

  const lay = (bars) => bars.flatMap((chords, b) => chords.map((chord, k) => ({
    t: b * barTicks + Math.round((k * barTicks) / chords.length),
    d: Math.round(barTicks / chords.length),
    chord,
    scale: chordScale(mode, chord),
  })));
  const under = (laid, t) => laid.findLast((c) => c.t <= t);
  const scaleFor = (laid, t) => under(laid, t);

  const suits = (laid, tune) => {
    let score = 0;
    let total = 0;
    for (const n of tune) {
      const { chord, scale } = under(laid, n.t);
      const w = weight(n.t, n.d, meter) * n.d;
      const pc = mod12(stepToMidi(0, scale, n.step));
      total += w;
      if (chord.tones.includes(pc)) score += w * (pc === chord.root ? 1 : 0.9);
      if (n.end && pc === chord.root) score += w * 0.5;
    }
    return score / total;
  };
  const choose = (list, tune) => {
    const ranked = list.map((text, i) => {
      const laid = lay(parseProgression(text));
      return { laid, text, i, fit: suits(laid, tune) };
    }).sort((a, b) => b.fit - a.fit || a.i - b.i);
    return ranked[rng.choice([0, 0, 0, 1, 1, 2]) % ranked.length];
  };
  const harmony = { A: choose(bank.a, sketches.A), B: choose(bank.b, sketches.B) };

  // --- the tune, fitted to the harmony ---

  const fitted = (section, { lift = 0, lo = low, hi = high } = {}) => {
    const laid = harmony[section].laid;
    const line = sketches[section].map((n) => {
      const { chord, scale } = scaleFor(laid, n.t);
      let want = stepToMidi(tonic, scale, n.step) + lift;
      while (want > hi - 2) want -= 12;
      while (want < lo + 2) want += 12;
      return { want, strong: weight(n.t, n.d, meter), end: n.end, tonic, chord, scale };
    });
    const pitches = fitTune(line, lo, hi);
    return sketches[section].map((n, i) => ({ t: n.t, d: n.d, m: pitches[i], end: n.end }));
  };
  // A tune that lies low goes up an octave: it has to be the thing you hear.
  const middleOf = (tune) => tune.reduce((sum, n) => sum + n.m * n.d, 0) / tune.reduce((sum, n) => sum + n.d, 0);
  const five = S.five && rng.random() < 0.5; // some snow songs leave out the fourth and seventh
  const tunes = { A: fitted('A'), B: fitted('B') };
  if (middleOf(tunes.A) < 68) {
    tunes.A = fitted('A', { lift: 12, lo: low + 7, hi: high + 4 });
    tunes.B = fitted('B', { lift: middleOf(tunes.B) < 70 ? 12 : 0, lo: low + 7, hi: high + 4 });
  }
  if (five) {
    for (const key of ['A', 'B']) {
      for (const n of tunes[key]) {
        const { chord } = under(harmony[key].laid, n.t);
        const pc = mod12(n.m - tonic);
        const at = [3, 6].indexOf(harmony[key].laid[0].scale.indexOf(pc));
        if (at >= 0 && !chord.tones.includes(pc)) n.m += at === 0 ? -1 : 1;
      }
    }
  }

  // --- everything else, section by section ---

  const patterns = {
    chords: pick(S.chords, CHORDS),
    middle: pick(S.middle, CHORDS),
    bass: pick(S.bass, BASS),
    groove: S.groove.length ? pick(S.groove, GROOVES) : null,
    counter: rng.choice(S.counter),
  };
  const bassB = pick(S.bass, BASS);
  const form = chooseForm(rng, S.form, barTicks * secondsPerTick);

  const parts = { lead: [], counter: [], chords: [], bass: [], beat: [] };
  const sections = [];
  const chordTrack = [];
  let bar = 0;
  let lastVoicing = null;

  /** Lay a chord pattern over one bar. */
  const comp = (pattern, at, laid, gain = 1) => {
    const steps = CHORDS[meter][pattern];
    // Arpeggios reach an octave above where they start, so they start lower: under the tune.
    const [floor, ceiling] = /[3-9]/.test(steps) ? [46, 56] : [51, 62];
    let open = [];
    const close = (t) => { for (const n of open) n.d = Math.max(SIXTEENTH / 2, t - n.t); open = []; };
    let current = null;
    for (let i = 0; i < steps.length; i++) {
      const t = at.section + at.bar * barTicks + i * SIXTEENTH;
      const here = under(laid, at.bar * barTicks + i * SIXTEENTH);
      if (here !== current) {
        // the chord changed under us: re-voice, and let nothing ring across
        if (current) close(t);
        current = here;
        lastVoicing = voice(here.chord, tonic, lastVoicing, floor, ceiling);
      }
      const c = steps[i];
      if (c === '.') continue;
      close(t);
      if (c === '_') continue;
      const accent = i % (BEAT[meter] / SIXTEENTH) === 0 ? 1 : 0.84;
      const notes = c === 'x' ? lastVoicing : [lastVoicing[Number(c) % lastVoicing.length] + 12 * Math.floor(Number(c) / lastVoicing.length)];
      open = notes.map((m) => ({ t, d: 0, m, v: gain * accent }));
      parts.chords.push(...open);
    }
    close(at.section + (at.bar + 1) * barTicks);
  };

  /** The nearest octave of a pitch class to a target, inside the bass register. */
  const bassAt = (pc, near) => {
    let best = null;
    for (let m = 31; m <= 50; m++) if (mod12(m) === mod12(pc) && (best === null || Math.abs(m - near) < Math.abs(best - near))) best = m;
    return best;
  };
  let lastRoot = 38;

  const walk = (pattern, at, laid) => {
    const steps = BASS[meter][pattern];
    let open = null;
    const close = (t) => { if (open) open.d = Math.max(SIXTEENTH / 2, t - open.t); open = null; };
    for (let i = 0; i < steps.length; i++) {
      const local = at.bar * barTicks + i * SIXTEENTH;
      const t = at.section + local;
      const here = under(laid, local);
      const root = bassAt(tonic + here.chord.bass, lastRoot);
      let c = steps[i];
      // a chord that changes mid-bar gets its root, whatever the pattern was doing
      if (here.t === local && i > 0 && c !== 'R') c = 'R';
      if (c === '.') continue;
      close(t);
      if (c === '_') continue;
      const next = laid[(laid.indexOf(here) + 1) % laid.length];
      const nextRoot = bassAt(tonic + next.chord.bass, root);
      const tone = (k) => root + mod12(here.chord.tones[k] - here.chord.bass);
      let m = root;
      if (c === '3') m = tone(1);
      else if (c === '5') m = here.chord.bass === here.chord.root ? tone(2) : root;
      else if (c === '8') m = root + 12;
      else if (c === '7') m = root - 2;
      else if (c === 'A') {
        // one scale step short of where it's going, from whichever side is nearer
        const from = nextRoot >= root ? -1 : 1;
        const s = next.scale.map((x) => mod12(x + tonic));
        m = nextRoot + from;
        if (!s.includes(mod12(m))) m += from;
        if (nextRoot === root) m = tone(2) - 12 >= 28 ? tone(2) - 12 : tone(2);
      }
      while (m > 55) m -= 12;
      open = { t, d: 0, m, v: i === 0 ? 1 : 0.86 };
      parts.bass.push(open);
      if (c === 'R') lastRoot = root;
    }
    close(at.section + (at.bar + 1) * barTicks);
  };

  const drum = (t, what, v) => parts.beat.push({ t, drum: what, v });
  const beat = (at, { fill = false, crash = false, light = false } = {}) => {
    if (!patterns.groove) return;
    const groove = GROOVES[meter][patterns.groove];
    const start = at.section + at.bar * barTicks;
    const steps = barTicks / SIXTEENTH;
    const fillFrom = fill ? steps - (meter === '4/4' ? 8 : 4) : steps;
    for (const [what, line] of Object.entries(groove)) {
      if (light && (what === 'snare' || what === 'tom')) continue;
      for (let i = 0; i < line.length; i++) {
        const v = { X: 1, x: 0.8, o: 0.46 }[line[i]];
        if (!v || (i >= fillFrom && what !== 'kick')) continue;
        drum(start + i * SIXTEENTH, what, v);
      }
    }
    if (crash) drum(start, 'crash', 0.7);
    if (fill) {
      const kitDrums = groove.snare || groove.tom ? ['snare', 'tomHigh', 'tomMid', 'tomLow'] : groove.conga ? ['conga'] : groove.rim ? ['rim'] : ['block'];
      const n = steps - fillFrom;
      for (let i = 0; i < n; i++) {
        if (kitDrums.length === 1 && i % 2 && rng.random() < 0.5) continue;
        if (i % 2 && rng.random() < 0.35) continue;
        const which = kitDrums[Math.min(kitDrums.length - 1, Math.floor((i / n) * kitDrums.length))];
        drum(start + (fillFrom + i) * SIXTEENTH, which, 0.5 + (0.4 * i) / n);
      }
    }
  };

  /** The fifth part: a second voice that knows when to keep quiet. */
  const counterpoint = (kind, sectionStart, key, tune) => {
    const laid = harmony[key].laid;
    const add = (t, d, m, v) => parts.counter.push({ t: sectionStart + t, d, m, v });
    if (kind === 'thirds') {
      // sings along underneath, a third or so below
      const line = tune.map((n) => {
        const { chord, scale } = scaleFor(laid, n.t);
        return { want: n.m - 4, strong: Math.max(0.35, weight(n.t, n.d, meter)), end: n.end, tonic, chord, scale };
      });
      const under3 = fitTune(line, 52, 80);
      tune.forEach((n, i) => { if (under3[i] < n.m - 1) add(n.t, n.d, under3[i], 0.8); });
    } else if (kind === 'answer') {
      // waits for the tune to stop for breath, then fills the gap
      tune.forEach((n, i) => {
        const nextAt = tune[i + 1]?.t ?? 8 * barTicks;
        const room = nextAt - n.t;
        if (room < 4 * EIGHTH) return;
        const from = n.t + 2 * EIGHTH;
        const count = Math.min(4, Math.floor((nextAt - from) / EIGHTH));
        if (count < 2) return;
        const rising = rng.random() < 0.6;
        const { chord } = under(laid, from);
        const tones = chord.tones.map((x) => tonic + x).flatMap((m) => [m, m + 12, m + 24]).filter((m) => m > n.m - 3 && m < n.m + 17).sort((a, b) => a - b);
        const run = tones.slice(0, count + 1);
        if (!rising) run.reverse();
        for (let k = 0; k < count && k < run.length; k++) {
          const t = from + k * EIGHTH;
          const here = under(laid, t).chord;
          const m = here.tones.includes(mod12(run[k] - tonic)) ? run[k] : tonic + 12 + here.root;
          add(t, EIGHTH * 0.8, m, 0.75 - k * 0.08);
        }
      });
    } else if (kind === 'sparkle') {
      // points of light: high chord notes, thinly scattered but the same every pass
      for (let b = 0; b < 8; b++) {
        for (let i = 0; i < barTicks / EIGHTH; i++) {
          if (rng.random() > (i === 0 ? 0.25 : 0.3)) continue;
          const t = b * barTicks + i * EIGHTH;
          const { chord } = under(laid, t);
          let m = tonic + 12 + rng.choice(chord.tones);
          while (m < 76) m += 12;
          while (m > 93) m -= 12;
          add(t, EIGHTH, m, rng.choice([0.45, 0.6, 0.75]));
        }
      }
    } else if (kind === 'canon') {
      // the same tune, a bar late and an octave down, bent to fit where it lands
      const late = barTicks;
      const kept = tune.filter((n) => n.t + late + n.d <= 8 * barTicks);
      const line = kept.map((n) => {
        const { chord, scale } = scaleFor(laid, n.t + late);
        return { want: n.m - 12, strong: Math.max(0.3, weight(n.t, n.d, meter)), end: n.end, tonic, chord, scale };
      });
      const follow = fitTune(line, 45, 74);
      kept.forEach((n, i) => add(n.t + late, n.d, follow[i], 0.85));
    } else {
      // guide: one long note per chord, moving by the smallest step available
      let last = tonic + 7;
      for (const c of laid) {
        const tones = [c.chord.tones[1], c.chord.tones.at(-1)].flatMap((x) => [tonic + x - 12, tonic + x, tonic + x + 12]).filter((m) => m >= 57 && m <= 79);
        const m = tones.reduce((a, b) => (Math.abs(b - last) < Math.abs(a - last) ? b : a));
        const previous = parts.counter.at(-1);
        if (previous && previous.m === m && previous.t + previous.d === sectionStart + c.t && c.t > 0) previous.d += c.d;
        else add(c.t, c.d, m, 0.7);
        last = m;
      }
    }
  };

  for (const mark of form) {
    const start = bar * barTicks;
    const key = mark === 'B' ? 'B' : 'A';
    const laid = harmony[key].laid;
    if (mark === 'i' || mark === 'f') {
      const bars = mark === 'f' ? 4 : S.fast ? 2 : 4;
      sections.push({ name: mark === 'f' ? 'fanfare' : 'intro', bar, bars });
      for (let b = 0; b < bars; b++) {
        const from = mark === 'f' ? b + 4 : b; // the fanfare uses the end of the tune, which resolves
        const at = { section: start - (mark === 'f' ? 4 * barTicks : 0), bar: from };
        comp(mark === 'f' ? 'pad' : patterns.chords, at, laid, mark === 'f' ? 1 : 0.9);
        if (mark === 'f' || b >= bars / 2) walk(mark === 'f' ? 'long' : patterns.bass, at, laid);
        if (mark === 'i' && b >= bars / 2) beat(at, { light: b < bars - 1, fill: b === bars - 1 });
        if (mark === 'f' && b === 0 && patterns.groove) drum(start, 'crash', 0.8);
        for (const c of laid) {
          if (Math.floor(c.t / barTicks) === from) chordTrack.push({ t: at.section + c.t, d: c.d, symbol: chordName(c.chord, tonic) });
        }
      }
      if (mark === 'f') {
        // all together, an octave of brass
        for (const n of tunes.A.filter((x) => x.t >= 4 * barTicks)) {
          const t = start + n.t - 4 * barTicks;
          parts.lead.push({ t, d: n.d, m: n.m, v: 1 });
          parts.counter.push({ t, d: n.d, m: n.m - 12, v: 0.8 });
          if (patterns.groove) drum(t, 'snare', 0.7);
        }
        if (patterns.groove) for (let k = 0; k < 4; k++) drum(start + 4 * barTicks - (4 - k) * SIXTEENTH, 'snare', 0.5 + k * 0.12);
      }
      bar += bars;
      continue;
    }
    const again = mark === 'a';
    const tune = tunes[key];
    sections.push({ name: key === 'B' ? 'middle' : again ? 'tune, with company' : 'tune', bar, bars: 8 });
    tune.forEach((n, i) => {
      parts.lead.push({ t: start + n.t, d: n.d, m: n.m, v: 0.82 + 0.18 * weight(n.t, n.d, meter) });
      // the second time round, longer notes are leaned into from a step above
      if (again && n.d >= 3 * EIGHTH && i > 0 && rng.random() < 0.35) {
        const { scale } = scaleFor(laid, n.t);
        const main = parts.lead.at(-1);
        const s = scale.map((x) => mod12(x + tonic));
        const above = s.includes(mod12(n.m + 1)) ? 1 : 2;
        parts.lead.push({ ...main, t: main.t + SIXTEENTH, d: main.d - SIXTEENTH });
        main.d = SIXTEENTH;
        main.m += above;
      }
    });
    const pattern = key === 'B' ? patterns.middle : patterns.chords;
    const bass = key === 'B' ? bassB : patterns.bass;
    for (let b = 0; b < 8; b++) {
      const at = { section: start, bar: b };
      comp(pattern, at, laid);
      walk(bass, at, laid);
      beat(at, { crash: b === 0 && Boolean(patterns.groove) && S.kit !== 'small' && S.kit !== 'wood', fill: b === 7 || (b === 3 && rng.random() < 0.3) });
    }
    if (again || key === 'B' || form.length === 1) counterpoint(patterns.counter, start, key, tune);
    for (const c of laid) chordTrack.push({ t: start + c.t, d: c.d, symbol: chordName(c.chord, tonic) });
    bar += 8;
  }

  const introBars = sections[0].name === 'intro' || sections[0].name === 'fanfare' ? sections[0].bars : 0;
  if (S.swing) swing(parts, S.swing);
  for (const list of Object.values(parts)) list.sort((a, b) => a.t - b.t);

  const ticks = bar * barTicks;
  return {
    name, style, suffix, mode, meter,
    key: KEY_NAMES[mod12(tonic)],
    tonic,
    bpm: tapped,
    secondsPerTick,
    barTicks,
    beatTicks: BEAT[meter],
    fast: Boolean(S.fast),
    swing: S.swing ?? 0,
    ticks,
    loopStart: introBars * barTicks, // the intro plays once
    bars: bar,
    seconds: ticks * secondsPerTick,
    sections,
    chords: chordTrack,
    progression: { A: harmony.A.text, B: harmony.B.text },
    patterns,
    sounds: { lead: S.lead[theme.voice], chords: S.chord, bass: S.low, counter: S.extra, kit: S.kit, space: S.space },
    parts,
  };
}

/** Keep loops between about 25 and 80 seconds, whatever the tempo. */
function chooseForm(rng, forms, barSeconds) {
  const bars = (f) => [...f].reduce((n, c) => n + (c === 'i' || c === 'f' ? 4 : 8), 0);
  const fits = forms.filter((f) => bars(f) * barSeconds <= 82);
  const form = fits.length ? rng.choice(fits) : forms.reduce((a, b) => (bars(b) < bars(a) ? b : a));
  return [...form];
}

/** Push the off-beat eighths late, and shorten what was leading into them. */
function swing(parts, amount) {
  const late = Math.round(EIGHTH * amount);
  const shift = (t) => (t % (2 * EIGHTH) === EIGHTH ? t + late : t % (2 * EIGHTH) > EIGHTH ? t + Math.round(late / 2) : t);
  for (const list of Object.values(parts)) {
    for (const n of list) {
      const end = n.t + (n.d ?? 0);
      n.t = shift(n.t);
      if (n.d) n.d = Math.max(SIXTEENTH / 2, shift(end) - n.t);
    }
  }
}

/** `bVI` in G -> `Eb`. */
function chordName(chord, tonic) {
  const suffix = /(maj7|add9|sus4|sus2|o7|o|\+|6|7)?(?:\/[357])?$/.exec(chord.symbol)[1] ?? '';
  const minor = /^[b#]?[iv]+/.test(chord.symbol) && suffix[0] !== 'o';
  const root = KEY_NAMES[mod12(tonic + chord.root)];
  const bass = chord.bass === chord.root ? '' : `/${KEY_NAMES[mod12(tonic + chord.bass)]}`;
  return `${root}${minor ? 'm' : ''}${suffix === 'o' ? 'dim' : suffix === 'o7' ? 'dim7' : suffix}${bass}`;
}
