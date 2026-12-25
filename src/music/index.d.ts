// Types for 8bit-sfx/music. Hand-written; tests/types.test.mjs keeps the list of exports honest.

type WebAudio<Name extends string> = typeof globalThis extends { [K in Name]: { prototype: infer T } } ? T : any;
type Bytes = ReturnType<typeof Uint8Array.of>;
type Samples = ReturnType<typeof Float32Array.of>;

export type Style =
  | 'title' | 'town' | 'shop' | 'overworld' | 'forest' | 'desert' | 'snow' | 'sea' | 'sky' | 'space' | 'cave'
  | 'castle' | 'haunt' | 'stealth' | 'puzzle' | 'battle' | 'boss' | 'chase' | 'victory' | 'gameover' | 'lament' | 'credits';

export type Stem = 'chords' | 'bass' | 'lead' | 'beat' | 'counter';

/** `<style>_<anything>`: the part after the underscore is the tune. `town_42` is `town_042`. */
export type SongName = `${Style}_${string}`;

/** One note. Times are in ticks, 96 to a quarter note. */
export interface Note {
  /** Start. */
  t: number;
  /** Length. */
  d: number;
  /** MIDI pitch; 60 is middle C. */
  m: number;
  /** Velocity, 0-1. */
  v: number;
}

export interface Hit {
  t: number;
  drum: 'kick' | 'snare' | 'rim' | 'hat' | 'open' | 'crash' | 'shaker' | 'tambourine' | 'block' | 'conga' | 'tom' | 'tomHigh' | 'tomMid' | 'tomLow';
  v: number;
}

export interface Section {
  name: 'intro' | 'fanfare' | 'tune' | 'tune, with company' | 'middle';
  /** First bar, counting from 0. */
  bar: number;
  bars: number;
}

/** A chord as a musician would write it, e.g. `Ebmaj7` or `C/E`. */
export interface ChordMark { t: number; d: number; symbol: string }

/** Everything the composer decided. The same name gives the same score. */
export interface Score {
  name: string;
  style: Style;
  suffix: string;
  key: string;
  /** Sharps in the key signature, or flats as a negative number. */
  signature: number;
  mode: string;
  meter: '4/4' | '3/4' | '6/8';
  /** As you'd tap it; in 6/8, dotted quarters. */
  bpm: number;
  bars: number;
  seconds: number;
  /** Length of the whole song, intro included, in ticks. */
  ticks: number;
  /** Where the loop comes back to; everything before it is intro. */
  loopStart: number;
  barTicks: number;
  beatTicks: number;
  secondsPerTick: number;
  /** MIDI pitch of the key note. */
  tonic: number;
  fast: boolean;
  swing: number;
  sections: Section[];
  chords: ChordMark[];
  progression: { A: string; B: string };
  patterns: Record<string, string | null>;
  sounds: { lead: string; chords: string; bass: string; counter: string; kit: string; space: number };
  parts: { lead: Note[]; counter: Note[]; chords: Note[]; bass: Note[]; beat: Hit[] };
}

export interface SongInfo {
  name: string;
  style: Style;
  suffix: string;
  description: string;
  key: string;
  mode: string;
  meter: Score['meter'];
  bpm: number;
  bars: number;
  /** Plays once, before the loop. 0 when there isn't one. */
  intro_s: number;
  loop_s: number;
  sections: Section[];
  chords: ChordMark[];
}

/** Sample positions to loop between. There is no seam: jump from `loopEnd` to `loopStart`. */
export interface LoopPoints { sampleRate: number; loopStart: number; loopEnd: number }

/** The 22 styles. */
export const STYLES: readonly Style[];
/** The five parts of the band. */
export const STEMS: readonly Stem[];
/** Numbered songs per style: 202. */
export const VARIATIONS: number;
/** Numbered songs in all: 4,444. */
export const COUNT: number;
/** Where each part comes in as intensity rises: [starts, fully in]. */
export const ENTRANCES: Readonly<Record<Stem, readonly [number, number]>>;

/** The one-line description of a style. */
export function styleCharacter(style: Style): string;
/** Every numbered song, `title_000` to `credits_201`. */
export function songNames(): SongName[];
/** The 22 songs that share a tune. */
export function soundtrack(suffix: string | number): SongName[];
/** One line on what this song is. Nothing is rendered. */
export function describeSong(name: SongName | (string & {})): string;
/** Facts about a song. Nothing is rendered. */
export function songInfo(name: SongName | (string & {})): SongInfo;
/** The notes themselves. */
export function score(name: SongName | (string & {})): Score;

/** Render the intro and one lap as stereo samples. Blocks for a moment; pages should use MusicPlayer. */
export function renderSong(name: SongName | (string & {}), options?: { intensity?: number }): LoopPoints & { left: Samples; right: Samples };
/** The five parts on their own, mono, sharing the same loop points. */
export function renderStems(name: SongName | (string & {})): LoopPoints & { stems: Record<Stem, Samples> };
/** A 44.1 kHz stereo WAV with loop points inside, or with `loops`, that many laps and a fade. */
export function songWav(name: SongName | (string & {}), options?: { loops?: number; fade?: number; intensity?: number }): Bytes;
/** A MIDI file with a named track per part, tempo, sections and loop markers. */
export function songMidi(name: SongName | (string & {}), options?: { loops?: number }): Bytes;

export interface MusicOptions {
  /** 'beat' (default) and 'bar' wait for the playing song's next one; 'now' doesn't. */
  on?: 'beat' | 'bar' | 'now';
  /** Seconds the old song takes to fade out underneath. */
  fade?: number;
  /** 'where it left off' picks the song up from where it was last left. */
  from?: 'start' | 'where it left off';
}

export interface Position { seconds: number; bar: number; beat: number; section: Section['name'] }

/** Loops one song at a time and changes between them in time with the music. */
export class MusicPlayer {
  constructor(options?: {
    context?: WebAudio<'AudioContext'>;
    /** Where to send the sound, if not straight to the speakers. */
    destination?: WebAudio<'AudioNode'>;
    volume?: number;
    intensity?: number;
    /** Rendered songs to keep in memory, about 25 MB each. Default 3. */
    keep?: number;
  });
  context: WebAudio<'AudioContext'> | null;
  destination: WebAudio<'AudioNode'> | null;
  keep: number;
  volume: number;
  /** 0 is just the chords; 1 is everybody. */
  intensity: number;
  /** The song playing now. */
  readonly current: string | null;
  /** Where the music is, or null in silence. Bars and beats count from 0. */
  readonly position: Position | null;
  /** Create or wake the AudioContext. Call it from a tap or a key press. */
  resume(): void;
  /** Compose and render ahead of time, in short slices so the page keeps running. */
  prepare(name: SongName | (string & {})): Promise<Score>;
  /** Null if something else was asked for while this one was being rendered. */
  play(name: SongName | (string & {}), options?: MusicOptions): Promise<Score | null>;
  stop(options?: { fade?: number }): void;
}
