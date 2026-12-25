// 8bit-sfx/music — songs from the same place as the sounds: a name.
//
// `town_042` is a style and a number. The style decides the tempo, the harmony, the
// drums and who plays; the number decides the tune. So `town_042`, `battle_042` and
// `boss_042` are one melody going through a story, and any number (or word) gives
// you a whole soundtrack that belongs together.

import { compose, parseSong } from './compose.js';
import { encodeMidi, encodeSong, mixdown } from './export.js';
import { ENTRANCES, MusicPlayer, stemLevel } from './player.js';
import { STEMS, renderScore, run } from './synth.js';
import { STYLES as TABLE } from './styles.js';

export { MusicPlayer, STEMS, ENTRANCES };

/** The 22 styles, in order. */
export const STYLES = Object.keys(TABLE);

/** Numbered songs per style, 000 to 201. Any other suffix works too. */
export const VARIATIONS = 202;

/** 22 styles x 202 = 4,444. */
export const COUNT = STYLES.length * VARIATIONS;

/** The one-line description of a style. */
export function styleCharacter(style) {
  if (!Object.hasOwn(TABLE, style)) throw new Error(`8bit-sfx/music: unknown style "${style}"`);
  return TABLE[style].character;
}

/** Every numbered song. */
export function songNames() {
  return STYLES.flatMap((s) => Array.from({ length: VARIATIONS }, (_, i) => `${s}_${String(i).padStart(3, '0')}`));
}

/** The 22 songs that share a tune: `soundtrack(42)`, or `soundtrack('hollow creek')`. */
export function soundtrack(suffix) {
  return STYLES.map((s) => {
    const { style, suffix: tidy } = parseSong(`${s}_${suffix}`);
    return `${style}_${tidy}`;
  });
}

/** The notes: every part, chord and section. What the synthesizer and the MIDI file are made from. */
export const score = compose;

const PLAYS = {
  pulse12: 'thin pulse', pulse25: 'bright pulse', pulse50: 'hollow square', saw: 'buzzing saw', tri: 'soft triangle',
  reed: 'reed', organ: 'organ', pluck: 'plucked string', bell: 'bell',
};
const COMPANY = {
  thirds: 'a second voice in harmony', answer: 'answers in the gaps', sparkle: 'high sparkles', canon: 'a canon a bar behind',
  guide: 'a slow line moving underneath',
};
const MOVES = {
  pad: 'held chords', swell: 'swelling chords', stabs: 'off-beat stabs', comp: 'syncopated chords', pump: 'pumping chords',
  chug: 'chugging chords', oompah: 'oom-pah chords', charleston: 'charleston chords', alberti: 'broken chords', rolling: 'rolling arpeggios',
  climbing: 'climbing arpeggios', cascade: 'falling arpeggios', flutter: 'fluttering arpeggios', weave: 'woven arpeggios',
  sparse: 'scattered notes', toll: 'tolling notes', pluck: 'plucked chords', waltz: 'waltz chords', lilt: 'lilting chords',
  sway: 'swaying chords', strum: 'strummed chords',
};

/** What makes a song different from its neighbours, in one line. No audio is rendered. */
export function describeSong(name) {
  const s = compose(name);
  const metre = s.meter === '3/4' ? ' waltz' : s.meter === '6/8' ? ' in six' : '';
  return `${s.key} ${s.mode}${metre}, ${s.bpm} bpm — ${PLAYS[s.sounds.lead]} over ${MOVES[s.patterns.chords]}, ${COMPANY[s.patterns.counter]}, `
    + `${Math.round((s.ticks - s.loopStart) * s.secondsPerTick)} s loop${s.loopStart ? ' after an intro' : ''}`;
}

/** Facts about a song, without rendering it. */
export function songInfo(name) {
  const s = compose(name);
  const intro = s.loopStart * s.secondsPerTick;
  return {
    name: s.name, style: s.style, suffix: s.suffix, description: describeSong(name),
    key: s.key, mode: s.mode, meter: s.meter, bpm: s.bpm, bars: s.bars,
    intro_s: Math.round(intro * 1000) / 1000,
    loop_s: Math.round((s.seconds - intro) * 1000) / 1000,
    sections: s.sections, chords: s.chords,
  };
}

/** Per-stem gains for an intensity, or undefined for the full band. */
const gainsFor = (intensity) => (intensity === undefined ? undefined
  : Object.fromEntries(STEMS.map((s) => [s, stemLevel(s, intensity)])));

/**
 * Render a song to samples. `left` and `right` cover the intro and one lap; to loop,
 * jump from `loopEnd` back to `loopStart` (both in samples) and there is no seam.
 * Takes a noticeable fraction of a second: in a page, prefer MusicPlayer, which
 * spreads the work out.
 */
export function renderSong(name, { intensity } = {}) {
  const r = run(renderScore(compose(name)));
  return { ...mixdown(r, r.loopEnd, gainsFor(intensity)), sampleRate: r.sampleRate, loopStart: r.loopStart, loopEnd: r.loopEnd };
}

/** The five parts separately, for mixing yourself. Same loop points for all of them. */
export function renderStems(name) {
  const { stems, sampleRate, loopStart, loopEnd } = run(renderScore(compose(name)));
  return { stems, sampleRate, loopStart, loopEnd };
}

/**
 * A 44.1 kHz stereo WAV. By default it holds the intro and one lap, with loop points
 * inside that game engines read. Pass `loops` for a version to listen to: that many
 * laps and a fade.
 */
export function songWav(name, { loops = 0, fade = 4, intensity } = {}) {
  return encodeSong(run(renderScore(compose(name))), { loops, fade, gains: gainsFor(intensity) });
}

/** A MIDI file: a track per part, named, with tempo, sections and loop markers. */
export function songMidi(name, { loops = 1 } = {}) {
  return encodeMidi(compose(name), { loops: Math.max(1, Math.round(loops)) });
}
