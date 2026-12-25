// Types for 8bit-sfx. Hand-written; tests/types.test.mjs keeps the list of exports honest.

/** Web Audio types when the project has the DOM library, `any` when it doesn't (plain Node). */
type WebAudio<Name extends string> = typeof globalThis extends { [K in Name]: { prototype: infer T } } ? T : any;

// Arrays backed by a plain ArrayBuffer, so they can go straight into `new Blob([...])`. Spelled this
// way because TypeScript before 5.7 has no `Uint8Array<ArrayBuffer>`.
type Bytes = ReturnType<typeof Uint8Array.of>;
type Samples = ReturnType<typeof Float32Array.of>;

/** The 50 categories. A sound's name is `<category>_<000-201>`, e.g. `kick_003`. */
export type Category =
  | 'jump' | 'coin' | 'laser' | 'explosion' | 'powerup' | 'hit' | 'blip' | 'alarm' | 'drone' | 'jingle'
  | 'ambient' | 'ui' | 'voice' | 'dog' | 'zombie' | 'monster' | 'water' | 'fire' | 'footstep' | 'mech'
  | 'person' | 'rpg' | 'gun' | 'zap' | 'smash' | 'whoosh' | 'crowd' | 'aura'
  | 'kick' | 'snare' | 'hihat' | 'tom' | 'cymbal' | 'perc' | 'bass' | 'sub' | 'lead' | 'pluck' | 'arp'
  | 'chord' | 'bell' | 'organ' | 'string' | 'brass' | 'reed' | 'pad' | 'riser' | 'impact' | 'glitch' | 'vinyl';

/** One line of the catalog. */
export interface CatalogEntry {
  /** Where the WAV goes if you export it: `kick/kick_003.wav`. */
  file: string;
  category: Category;
  /** What makes this sound different from its neighbours. */
  description: string;
  duration_s: number;
  sample_rate: 22050;
  bits: 8;
  channels: 1;
  /** Highest absolute sample `render()` returns. For a mix: `volume = target / peak`. */
  peak: number;
  /** Root-mean-square of the whole sound. */
  rms: number;
  /** Present on sounds built to repeat without a seam. */
  loop?: true;
  /** Ported game sounds only: the event name, e.g. `levelup`. */
  label?: string;
  /** Ported game sounds only: level relative to the loudest of the set. */
  gain?: number;
}

export interface Manifest {
  name: '8bit-sfx';
  version: string;
  count: number;
  categories: number;
  sample_rate: 22050;
  format: string;
  generator: string;
  character: Record<Category, string>;
  effects: CatalogEntry[];
}

/** Samples per second of everything this library makes: 22050. */
export const SR: 22050;
export const SAMPLE_RATE: 22050;
export const CATEGORIES: readonly Category[];
export const GAME_CATEGORIES: readonly Category[];
export const MUSIC_CATEGORIES: readonly Category[];
/** Sounds per category: 202. */
export const VARIATIONS: number;
export const GENERATED_COUNTS: Readonly<Record<Category, number>>;
/** Every sound in the library: 10,100. */
export const COUNT: number;
/** Event names of the sounds ported from pixel-rpg, e.g. `levelup` for `rpg_levelup`. */
export const PORTED_NAMES: readonly string[];

/** Every name, in catalog order. No synthesis. */
export function effectNames(): string[];
/** Zero-padded index used in names: 7 -> "007". */
export function padIndex(i: number): string;
/** The one-line description of a category. */
export function categoryCharacter(category: Category | (string & {})): string;

/** Mono samples in [-1, 1) at 22050 Hz. The same name always gives the same samples. */
export function render(name: string): Samples;
/** The same sound as raw 8-bit unsigned PCM. */
export function renderPcm(name: string): Bytes;
/** The same sound as a complete .wav file. */
export function renderWav(name: string): Bytes;
/** The catalog's description of a sound. */
export function describe(name: string): string;
/** Length in seconds. Synthesizes the sound, so prefer the catalog when listing many. */
export function duration(name: string): number;
/** The sound's whole catalog entry, worked out from a single synthesis. */
export function describeFull(name: string): CatalogEntry & { name: string };

/** The prebuilt catalog: every sound's description, length and loudness, with nothing synthesized. */
export function loadManifest(options?: { base?: string | URL }): Promise<Manifest>;
/** Where a sound's WAV would live if exported. */
export function soundUrl(name: string, options?: { base?: string | URL }): URL;

export interface PlayOptions {
  /** 0-1, on top of the player's own volume. */
  volume?: number;
  /** Playback speed; also moves the pitch. */
  rate?: number;
  /** Seconds from now. */
  when?: number;
  /** Repeat until `stop()`. Seamless for `aura` and anything the catalog marks `loop`. */
  loop?: boolean;
}

/** Web Audio playback: synthesizes on first use, then plays from cache. */
export class SfxPlayer {
  constructor(options?: { context?: WebAudio<'AudioContext'>; volume?: number });
  context: WebAudio<'AudioContext'> | null;
  volume: number;
  muted: boolean;
  /** Create or wake the AudioContext. Call it from a user gesture. */
  resume(): void;
  /** Synthesize and cache a sound ahead of time. */
  prepare(name: string): WebAudio<'AudioBuffer'>;
  load(...names: (string | string[])[]): Promise<void>;
  /** Null when muted, or where there is no Web Audio. */
  play(name: string, options?: PlayOptions): WebAudio<'AudioBufferSourceNode'> | null;
  /** Fade out and stop something `play()` returned. */
  stop(node: WebAudio<'AudioBufferSourceNode'> | null, fade?: number): void;
}
