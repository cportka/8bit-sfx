// Plays songs through Web Audio: five looping stems per song, started on the same
// sample, so the band can thin out or fill up while it plays.

import { compose } from './compose.js';
import { PAN, STEMS, renderScore } from './synth.js';

/** Where each stem comes in as `intensity` rises: [starts, fully in]. */
export const ENTRANCES = {
  chords: [-1, -0.5],
  bass: [0.02, 0.25],
  lead: [0.25, 0.5],
  beat: [0.5, 0.75],
  counter: [0.75, 1],
};

/** Level of one stem at an intensity from 0 to 1. */
export function stemLevel(stem, intensity) {
  const [from, to] = ENTRANCES[stem];
  const x = Math.max(0, Math.min(1, (intensity - from) / (to - from)));
  return x * x * (3 - 2 * x);
}

// Give the page a turn. Not scheduler.yield(), which jumps back to the front of the
// queue and starves the game it was meant to be polite to; and not setTimeout, which
// browsers slow to a crawl in a background tab.
const breathe = () => new Promise((resolve) => {
  if (typeof MessageChannel !== 'function') {
    setTimeout(resolve);
    return;
  }
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = () => {
    port1.close();
    resolve();
  };
  port2.postMessage(0);
});
const now = () => (globalThis.performance ?? Date).now();

/** Render a score a few milliseconds at a time, letting the page draw in between. */
export async function renderSliced(score, sliceMs = 6) {
  const work = renderScore(score);
  let until = now() + sliceMs;
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
    if (now() > until) {
      await breathe();
      until = now() + sliceMs;
    }
  }
}

export class MusicPlayer {
  #volume;
  #intensity;
  #cache = new Map(); // name -> { score, buffers, loopStart, loopEnd, intro, body }, oldest first
  #rendering = new Map(); // name -> promise, so two calls share one render
  #out = null;
  #current = null;
  #places = new Map(); // where a song had got to when it was last left
  #request = 0;

  /**
   * @param {{context?: AudioContext, destination?: AudioNode, volume?: number, intensity?: number, keep?: number}} [opts]
   *   `keep` is how many rendered songs stay in memory (about 25 MB each)
   */
  constructor({ context, destination, volume = 1, intensity = 1, keep = 3 } = {}) {
    this.context = context ?? null;
    this.destination = destination ?? null;
    this.keep = Math.max(1, keep);
    this.#volume = volume;
    this.#intensity = Math.max(0, Math.min(1, intensity));
  }

  /** Create (or wake) the AudioContext. Call it from a tap or a key press. */
  resume() {
    if (!this.context) {
      const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Ctx) return;
      this.context = new Ctx();
    }
    // Safari says 'interrupted' after a phone call or a lock screen, and needs the same nudge.
    // The only context that refuses is an offline one, which starts when it's told to render.
    if (this.context.state === 'suspended' || this.context.state === 'interrupted') this.context.resume()?.catch?.(() => {});
  }

  /** The song playing now, or null. */
  get current() { return this.#current?.song.score.name ?? null; }

  get volume() { return this.#volume; }
  set volume(v) {
    this.#volume = Math.max(0, v);
    if (this.#out) this.#glide(this.#out.gain, this.#volume, 0.03);
  }

  /** 0 is just the chords; 1 is everybody. Bass, tune, drums and second voice join in turn. */
  get intensity() { return this.#intensity; }
  set intensity(v) {
    this.#intensity = Math.max(0, Math.min(1, v));
    if (!this.#current) return;
    for (const stem of STEMS) this.#glide(this.#current.levels[stem].gain, stemLevel(stem, this.#intensity), 0.25);
  }

  #glide(param, value, time) {
    const t = this.context.currentTime;
    param.cancelScheduledValues(t);
    param.setTargetAtTime(value, t, time);
  }

  /**
   * Compose and render a song ahead of time, so play() starts at once. Works in short
   * slices; a game keeps drawing while it happens.
   */
  async prepare(name) {
    const score = compose(name);
    const cached = this.#cache.get(score.name);
    if (cached) {
      this.#cache.delete(score.name); // most recently used goes to the back
      this.#cache.set(score.name, cached);
      return score;
    }
    this.resume();
    if (!this.context) throw new Error('8bit-sfx/music: no AudioContext available');
    let pending = this.#rendering.get(score.name);
    if (!pending) {
      pending = renderSliced(score).then(async (r) => {
        const buffers = {};
        for (const stem of STEMS) {
          if (!score.parts[stem].length) continue;
          const buffer = this.context.createBuffer(1, r.loopEnd, r.sampleRate);
          buffer.getChannelData(0).set(r.stems[stem]);
          delete r.stems[stem]; // a song is big enough without two of it
          buffers[stem] = buffer;
          await breathe();
        }
        const { sampleRate: rate } = r;
        this.#cache.set(score.name, {
          score, buffers, loopStart: r.loopStart / rate, loopEnd: r.loopEnd / rate, intro: r.intro / rate, body: r.body / rate,
        });
        for (const old of this.#cache.keys()) {
          if (this.#cache.size <= this.keep) break;
          if (old !== this.current && old !== score.name) this.#cache.delete(old);
        }
      }).finally(() => this.#rendering.delete(score.name));
      this.#rendering.set(score.name, pending);
    }
    await pending;
    return score;
  }

  /**
   * Play a song on a loop. If another is playing, the new one comes in on its next
   * beat and the old one fades out underneath. Asking for the song that's already
   * playing does nothing, so it's safe to call every time a room is entered.
   *
   * @param {string} name e.g. `town_042`
   * @param {{on?: 'beat'|'bar'|'now', fade?: number, from?: 'start'|'where it left off'}} [opts]
   */
  async play(name, { on = 'beat', fade = 0.5, from = 'start' } = {}) {
    this.resume();
    if (!this.context) return null;
    const request = ++this.#request;
    const score = await this.prepare(name);
    // another play() or stop() while this one was rendering wins
    if (request !== this.#request) return null;
    if (this.current === score.name) return score;

    const ctx = this.context;
    if (!this.#out) {
      this.#out = ctx.createGain();
      this.#out.gain.value = this.#volume;
      this.#out.connect(this.destination ?? ctx.destination);
    }
    const song = this.#cache.get(score.name);
    const soon = ctx.currentTime + 0.06;
    let at = soon;
    if (this.#current && on !== 'now') {
      // wait for the old song's next beat (or bar), so the change lands in time
      const old = this.#current.song.score;
      const unit = (on === 'bar' ? old.barTicks : old.beatTicks) * old.secondsPerTick;
      const into = this.#elapsed(this.#current, soon);
      const start = this.#current.song.intro;
      const phase = (into < start ? into : into - start) % unit;
      at = soon + ((unit - phase) % unit);
    }
    const offset = from === 'where it left off' ? this.#places.get(score.name) ?? 0 : 0;
    if (this.#current) this.#leave(this.#current, at, fade);

    const levels = {};
    const sources = [];
    const master = ctx.createGain();
    master.connect(this.#out);
    if (offset) {
      master.gain.setValueAtTime(0, at);
      master.gain.linearRampToValueAtTime(1, at + 0.04); // mid-song, so ease in
    }
    for (const stem of STEMS) {
      const level = ctx.createGain();
      level.gain.value = stemLevel(stem, this.#intensity);
      levels[stem] = level;
      if (!song.buffers[stem]) continue;
      const src = ctx.createBufferSource();
      src.buffer = song.buffers[stem];
      src.loop = true;
      src.loopStart = song.loopStart;
      src.loopEnd = song.loopEnd;
      src.connect(level);
      if (ctx.createStereoPanner) {
        const pan = ctx.createStereoPanner();
        pan.pan.value = PAN[stem];
        level.connect(pan);
        pan.connect(master);
      } else level.connect(master);
      src.start(at, offset);
      sources.push(src);
    }
    this.#current = { song, at, offset, levels, sources, master };
    return score;
  }

  #elapsed(voice, time) { return Math.max(0, time - voice.at) + voice.offset; }

  /** Position in the song's own timeline, with the loop folded away. */
  #place(voice, time) {
    const { intro, body } = voice.song;
    const t = this.#elapsed(voice, time);
    return t < intro ? t : intro + ((t - intro) % body);
  }

  #leave(voice, at, fade) {
    this.#places.set(voice.song.score.name, this.#place(voice, at));
    const g = voice.master.gain;
    g.cancelScheduledValues(at);
    g.setValueAtTime(1, at);
    g.linearRampToValueAtTime(0, at + Math.max(0.01, fade));
    for (const src of voice.sources) src.stop(at + Math.max(0.01, fade) + 0.05);
  }

  /** Fade out and stop. */
  stop({ fade = 1 } = {}) {
    this.#request++;
    if (!this.#current) return;
    this.#leave(this.#current, this.context.currentTime, fade);
    this.#current = null;
  }

  /**
   * Where the music is, for lights, cutscenes and progress bars. `null` when nothing
   * is playing. Bars and beats count from 0.
   */
  get position() {
    if (!this.#current) return null;
    const { score } = this.#current.song;
    const seconds = this.#place(this.#current, this.context.currentTime);
    const ticks = seconds / score.secondsPerTick;
    const bar = Math.min(score.bars - 1, Math.floor(ticks / score.barTicks));
    return {
      seconds,
      bar,
      beat: Math.floor((ticks - bar * score.barTicks) / score.beatTicks),
      section: score.sections.findLast((s) => s.bar <= bar).name,
    };
  }
}
