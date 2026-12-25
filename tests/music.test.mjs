// Songs, checked the way a musician would check them. Nobody can listen to 4,444
// songs in CI, but most of what makes music sound wrong can be measured: notes that
// clash, tunes you can't hear, parts out of range, loops that stumble.
//
// Locally this composes every fifth song; in CI (or with FULL=1), all of them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

import {
  COUNT, ENTRANCES, MusicPlayer, STEMS, STYLES, VARIATIONS, describeSong, renderSong, renderStems, score, songInfo,
  songMidi, songNames, songWav, soundtrack, styleCharacter,
} from '../src/music/index.js';
import { CATEGORIES } from '../src/index.js';
import { HARMONY, STYLES as TABLE, CHORDS, BASS, GROOVES } from '../src/music/styles.js';
import { MODES, chordScale, nameChord, nameKey, parseChord, parseProgression } from '../src/music/theory.js';
import { loudness, panGains, PAN } from '../src/music/synth.js';
import { stemLevel } from '../src/music/player.js';

const all = Boolean(process.env.CI || process.env.FULL);
const names = songNames().filter((_, i) => all || i % 5 === 0);
const songs = names.map(score);
const pc = (x) => ((x % 12) + 12) % 12;
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

test('there are 22 styles x 202 numbers = 4,444 songs, and other suffixes work too', () => {
  assert.equal(STYLES.length, 22);
  assert.equal(VARIATIONS, 202);
  assert.equal(COUNT, 4444);
  assert.equal(new Set(songNames()).size, COUNT);
  for (const s of STYLES) {
    assert.ok(!CATEGORIES.includes(s), `${s} is also a sound category`);
    assert.ok(styleCharacter(s).length >= 15);
  }
  assert.equal(score('town_42').name, 'town_042', 'short numbers are padded');
  assert.equal(score('town_7').name, 'town_007');
  assert.notDeepEqual(score('town_hollow creek').parts, score('town_042').parts);
  assert.deepEqual(soundtrack(7).slice(0, 2), ['title_007', 'town_007']);
  assert.equal(soundtrack('ivy')[1], 'town_ivy');
  assert.throws(() => score('polka_001'), /isn't a song/);
  assert.throws(() => score('town'), /isn't a song/);
  assert.throws(() => score('town_'), /needs something after the underscore/);
  assert.throws(() => styleCharacter('polka'), /unknown style/);
});

test('every style is playable in every metre it lists', () => {
  for (const [name, s] of Object.entries(TABLE)) {
    for (const meter of s.meters) {
      assert.ok(s.chords.some((k) => CHORDS[meter][k]), `${name}: no chord pattern for ${meter}`);
      assert.ok(s.middle.some((k) => CHORDS[meter][k]), `${name}: no middle pattern for ${meter}`);
      assert.ok(s.bass.some((k) => BASS[meter][k]), `${name}: no bass for ${meter}`);
      if (s.groove.length) assert.ok(s.groove.some((k) => GROOVES[meter][k]), `${name}: no groove for ${meter}`);
    }
  }
  for (const bank of Object.values(HARMONY)) for (const p of [...bank.a, ...bank.b]) assert.equal(parseProgression(p).length, 8, p);
});

test('scales bend to fit chords from outside the key', () => {
  const scale = (mode, chord) => chordScale(mode, parseChord(chord));
  assert.deepEqual(scale('minor', 'V'), [0, 2, 3, 5, 7, 8, 11], 'a raised seventh over V');
  assert.deepEqual(scale('major', 'bVI'), [0, 2, 3, 5, 7, 8, 11], 'borrowed flats over bVI');
  assert.deepEqual(scale('major', 'VI7'), [1, 2, 4, 5, 7, 9, 11], 'even the tonic, when the chord needs it raised');
  assert.deepEqual(scale('major', 'ii'), [0, 2, 4, 5, 7, 9, 11]);
  assert.throws(() => parseChord('Q7'), /can't read chord/);
});

test('keys and chords are spelled the way a musician would', () => {
  const key = (pitch, mode) => nameKey(pitch, mode).name;
  assert.equal(key(1, 'major'), 'Db');
  assert.equal(key(1, 'minor'), 'C#', 'four sharps, not eight flats');
  assert.equal(key(8, 'minor'), 'G#');
  assert.equal(key(10, 'minor'), 'Bb');
  assert.equal(nameKey(4, 'lydian').signature, 5);
  assert.equal(nameKey(5, 'major').signature, -1);
  for (const mode of Object.keys(MODES)) {
    for (let t = 0; t < 12; t++) assert.ok(Math.abs(nameKey(t, mode).signature) <= 6, `${key(t, mode)} ${mode}`);
  }
  const chord = (symbol, inKey) => nameChord(parseChord(symbol), inKey);
  assert.equal(chord('vi7', 'E'), 'C#m7');
  assert.equal(chord('bVI', 'G'), 'Eb');
  assert.equal(chord('V/3', 'A'), 'E/G#');
  assert.equal(chord('V7', 'C#'), 'G#7');
  assert.equal(chord('iio', 'C'), 'Ddim');
  assert.equal(chord('#ivo7', 'F'), 'Bdim7');
  assert.equal(chord('bVI', 'Eb'), 'Cb');
  // whatever a chord is called, the name has to mean the notes that are played
  const pitch = (name) => ({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 })[name[0]] + (name[1] === '#' ? 1 : name[1] === 'b' ? -1 : 0);
  for (const bank of Object.values(HARMONY)) {
    for (const text of [...bank.a, ...bank.b]) {
      for (const c of parseProgression(text).flat()) {
        for (let t = 0; t < 12; t++) {
          const inKey = key(t, 'major');
          const [root, bass = root] = nameChord(c, inKey).split('/');
          assert.equal(pc(pitch(root)), pc(t + c.root), `${c.symbol} in ${inKey} is not ${root}`);
          assert.equal(pc(pitch(bass)), pc(t + c.bass), `${c.symbol} in ${inKey} has no ${bass} in the bass`);
        }
      }
    }
  }
});

test('a song in a mode uses that mode', () => {
  // the note that makes each mode what it is has to turn up in the chords or the tune
  const tell = { lydian: 6, dorian: 9, mixolydian: 10, phrygian: 1, 'phrygian dominant': 1 };
  for (const s of songs.filter((x) => x.mode in tell)) {
    const notes = [...s.parts.chords, ...s.parts.lead, ...s.parts.bass].map((n) => pc(n.m - s.tonic));
    assert.ok(notes.includes(tell[s.mode]), `${s.name} says it is ${s.mode}`);
  }
});

test('the same name gives the same song', async () => {
  assert.deepEqual(score('boss_101'), score('boss_101'));
  if (!all) return; // the digests cover every song, so they need every song
  const file = new URL('./golden-songs.json', import.meta.url);
  const golden = JSON.parse(await readFile(file, 'utf8').catch(() => '{}'));
  const now = Object.fromEntries(STYLES.map((s) => [s, createHash('sha256')
    .update(JSON.stringify(songs.filter((x) => x.style === s))).digest('hex').slice(0, 16)]));
  if (process.env.RECORD_SONGS && !Object.keys(golden).length) {
    await writeFile(file, JSON.stringify(now, null, 1) + '\n');
    return;
  }
  const changed = STYLES.filter((s) => now[s] !== golden[s]);
  assert.deepEqual(changed, [], 'these styles no longer compose what they used to');
});

test('a number is a tune: the same shape in every style, and nobody else\'s', () => {
  const shape = (name) => {
    const s = score(name);
    const from = s.sections.find((x) => x.name === 'tune').bar * s.barTicks;
    const line = s.parts.lead.filter((n) => n.t >= from && n.t < from + 8 * s.barTicks).map((n) => n.m);
    const middle = mean(line);
    return line.map((m) => m - middle);
  };
  const alike = (a, b) => {
    const n = Math.min(a.length, b.length);
    let ab = 0;
    let aa = 0;
    let bb = 0;
    for (let i = 0; i < n; i++) {
      ab += a[i] * b[i];
      aa += a[i] ** 2;
      bb += b[i] ** 2;
    }
    return ab / Math.sqrt(aa * bb || 1);
  };
  const same = [];
  const different = [];
  for (let i = 0; i < VARIATIONS; i += 9) {
    const shapes = soundtrack(i).map(shape);
    for (const s of shapes.slice(1)) {
      assert.equal(s.length, shapes[0].length, 'a tune has the same number of notes in every style');
      same.push(alike(shapes[0], s));
    }
    different.push(alike(shapes[0], shape(`title_${i + 1}`)));
  }
  assert.ok(mean(same) > 0.85, `one number should be one tune (${mean(same).toFixed(2)})`);
  assert.ok(Math.abs(mean(different)) < 0.25, `two numbers should be two tunes (${mean(different).toFixed(2)})`);

  for (const style of STYLES) {
    const tunes = songs.filter((s) => s.style === style).map((s) => s.parts.lead.map((n) => `${n.m - s.tonic}:${n.d}`).join());
    assert.equal(new Set(tunes).size, tunes.length, `${style}: two numbers got the same tune`);
  }
});

test('nothing is written that can\'t be played', () => {
  for (const s of songs) {
    for (const [part, list] of Object.entries(s.parts)) {
      for (const n of list) {
        assert.ok(n.t >= 0 && n.t < s.ticks, `${s.name} ${part}: starts outside the song`);
        assert.ok(n.v > 0 && n.v <= 1, `${s.name} ${part}: velocity ${n.v}`);
        if (part === 'beat') continue;
        assert.ok(n.d > 0 && n.t + n.d <= s.ticks + 48, `${s.name} ${part}: runs past the end`);
        assert.ok(Number.isInteger(n.m), `${s.name} ${part}: pitch ${n.m}`);
      }
    }
    for (const part of ['lead', 'bass', 'counter']) {
      const list = s.parts[part];
      for (let i = 1; i < list.length; i++) assert.ok(list[i].t >= list[i - 1].t + list[i - 1].d - 1, `${s.name} ${part}: two notes at once`);
    }
    const inRange = (part, lo, hi) => s.parts[part].every((n) => n.m >= lo && n.m <= hi);
    assert.ok(inRange('lead', 55, 92), `${s.name}: tune out of range`);
    assert.ok(inRange('bass', 28, 55), `${s.name}: bass out of range`);
    assert.ok(inRange('chords', 45, 74), `${s.name}: chords out of range`);
    assert.ok(s.seconds > 12 && s.seconds < 105, `${s.name}: ${s.seconds.toFixed(0)} s`);
  }
});

test('the tune agrees with the harmony and sits on top of it', () => {
  let held = 0;
  let clash = 0;
  let above = 0;
  let together = 0;
  let steps = 0;
  let wide = 0;
  for (const s of songs) {
    const at = (list, t) => list.filter((n) => n.t <= t && t < n.t + n.d);
    s.parts.lead.forEach((n, i) => {
      if (i) {
        steps++;
        if (Math.abs(n.m - s.parts.lead[i - 1].m) > 9) wide++;
      }
      if (n.d < 72) return;
      const under = [...at(s.parts.chords, n.t + 2), ...at(s.parts.bass, n.t + 2)];
      if (!under.length) return;
      held++;
      // a semitone from something sounding, and not a note anyone else is playing.
      // A major seventh over the root is a colour, not a clash, so only count minor seconds up.
      if (!under.some((o) => pc(o.m) === pc(n.m)) && under.some((o) => pc(n.m - o.m) === 1)) clash++;
      for (const c of at(s.parts.chords, n.t + 2)) {
        together++;
        if (c.m > n.m) above++;
      }
    });
  }
  assert.ok(clash / held < 0.01, `${((100 * clash) / held).toFixed(2)}% of held notes grate`);
  assert.ok(above / together < 0.01, `chords cover the tune ${((100 * above) / together).toFixed(2)}% of the time`);
  assert.ok(wide / steps < 0.02, `${((100 * wide) / steps).toFixed(2)}% of steps are wider than a sixth`);
});

test('descriptions are true and tell songs apart', () => {
  const said = songs.map((s) => describeSong(s.name));
  assert.ok(new Set(said).size > 0.95 * said.length);
  for (const s of songs.filter((_, i) => i % 40 === 0)) {
    const info = songInfo(s.name);
    assert.ok(info.description.startsWith(`${s.key} ${s.mode}`));
    assert.match(info.description, new RegExp(`${s.bpm} bpm`));
    assert.ok(info.description.length <= 140, info.description);
    assert.ok(Math.abs(info.intro_s + info.loop_s - s.seconds) < 0.002);
    // tapping along: the beat really is that fast
    assert.ok(Math.abs(60 / (s.beatTicks * s.secondsPerTick) - (s.fast ? s.bpm / 2 : s.bpm)) < 1e-6);
  }
});

// --- sound -----------------------------------------------------------------

const RENDERED = ['town_042', 'battle_042', 'castle_019', 'cave_007', 'victory_012', 'lament_031', 'sea_120', 'boss_003'];

test('songs render clean, level, and loop without a seam', () => {
  for (const name of RENDERED) {
    const { stems, sampleRate, loopStart, loopEnd } = renderStems(name);
    const { left, right } = renderSong(name);
    assert.equal(left.length, loopEnd);
    let peak = 0;
    let bad = 0;
    for (let i = 0; i < left.length; i++) {
      if (!Number.isFinite(left[i] + right[i])) bad++;
      peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
    }
    assert.equal(bad, 0, `${name}: not a number`);
    assert.ok(peak > 0.25 && peak <= 0.901, `${name}: peak ${peak.toFixed(2)}`);

    const s = score(name);
    for (const stem of STEMS) {
      const x = stems[stem];
      assert.equal(x.length, loopEnd);
      let energy = 0;
      for (const v of x) energy += v * v;
      if (!s.parts[stem].length) {
        assert.equal(energy, 0);
        continue;
      }
      const rms = Math.sqrt(energy / x.length);
      assert.ok(rms > 0.002, `${name}: ${stem} is silent`);
      // The end of the buffer has to leave everything (notes, echoes, room) as the loop
      // start finds it. Compare the last 50 ms before each.
      let off = 0;
      const w = Math.round(sampleRate * 0.05);
      for (let k = 1; k <= w; k++) off += (x[loopEnd - k] - x[loopStart - k]) ** 2;
      assert.ok(Math.sqrt(off / w) < rms * 0.03, `${name}: ${stem} doesn't join up`);
    }
  }
});

test('songs are about as loud as each other', () => {
  // the same measure the synthesizer uses, minus the ear filter, taken from the finished mix
  const levels = RENDERED.map((name) => {
    const { left, right, sampleRate } = renderSong(name);
    const hop = Math.round(sampleRate / 10);
    const blocks = Array.from({ length: Math.floor(left.length / hop) }, (_, b) => {
      let e = 0;
      for (let i = b * hop; i < (b + 1) * hop; i++) e += left[i] ** 2 + right[i] ** 2;
      return e / hop;
    });
    return loudness(blocks);
  });
  assert.ok(Math.max(...levels) - Math.min(...levels) < 5, levels.map((x) => x.toFixed(1)).join(' '));
});

test('intensity brings the band in one at a time', () => {
  const playing = (x) => STEMS.filter((s) => stemLevel(s, x) > 0.5);
  assert.deepEqual(playing(0), ['chords']);
  assert.deepEqual(playing(0.25), ['chords', 'bass']);
  assert.deepEqual(playing(0.5), ['chords', 'bass', 'lead']);
  assert.deepEqual(playing(0.75), ['chords', 'bass', 'lead', 'beat']);
  assert.deepEqual(playing(1), STEMS);
  assert.deepEqual(Object.keys(ENTRANCES).sort(), [...STEMS].sort());
  const [l, r] = panGains(PAN.bass);
  assert.ok(Math.abs(l - r) < 1e-12, 'bass in the middle');
});

test('songWav: a loopable file by default, a listening copy on request', () => {
  const loop = songWav('victory_012');
  const view = new DataView(loop.buffer);
  const text = (at) => String.fromCharCode(...loop.subarray(at, at + 4));
  assert.equal(text(0) + text(8), 'RIFFWAVE');
  assert.equal(view.getUint32(4, true), loop.length - 8);
  assert.equal(view.getUint16(22, true), 2, 'stereo');
  assert.equal(view.getUint32(24, true), 44100);
  assert.equal(view.getUint16(34, true), 16);
  const data = view.getUint32(40, true);
  const { loopStart, loopEnd } = renderSong('victory_012');
  assert.equal(data / 4, loopEnd * 2);
  assert.equal(text(44 + data), 'smpl', 'loop points for game engines');
  assert.equal(view.getUint32(44 + data + 36, true), 1);
  assert.equal(view.getUint32(44 + data + 52, true), loopStart * 2);
  assert.equal(view.getUint32(44 + data + 56, true), loopEnd * 2 - 1);

  const info = songInfo('victory_012');
  const twice = songWav('victory_012', { loops: 2, fade: 3 });
  const seconds = new DataView(twice.buffer).getUint32(40, true) / 4 / 44100;
  assert.ok(Math.abs(seconds - (info.intro_s + 2 * info.loop_s + 3)) < 0.01);
  const last = new Int16Array(twice.buffer.slice(-400));
  assert.ok(last.every((v) => Math.abs(v) < 40), 'ends in silence');
});

/** A small, strict MIDI reader: enough to prove another program could read ours. */
function readMidi(bytes) {
  const view = new DataView(bytes.buffer);
  const text = (at) => String.fromCharCode(...bytes.subarray(at, at + 4));
  assert.equal(text(0), 'MThd');
  assert.equal(view.getUint16(8), 1, 'format 1');
  const tracks = [];
  let at = 14;
  for (let k = 0; k < view.getUint16(10); k++) {
    assert.equal(text(at), 'MTrk');
    const end = at + 8 + view.getUint32(at + 4);
    at += 8;
    let t = 0;
    const events = [];
    const varint = () => {
      let n = 0;
      let b;
      do {
        b = bytes[at++];
        n = n * 128 + (b & 127);
      } while (b & 128);
      return n;
    };
    while (at < end) {
      t += varint();
      const status = bytes[at++];
      if (status === 0xff) {
        const type = bytes[at++];
        const n = varint();
        events.push({ t, meta: type, data: bytes.subarray(at, at + n) });
        at += n;
      } else {
        assert.ok(status >= 0x80 && status < 0xf0, 'a status byte');
        const n = (status & 0xf0) === 0xc0 ? 1 : 2;
        events.push({ t, kind: status & 0xf0, channel: status & 15, a: bytes[at], b: bytes[at + 1] });
        at += n;
      }
    }
    assert.equal(at, end, 'track length');
    assert.equal(events.at(-1).meta, 0x2f, 'end of track');
    tracks.push(events);
  }
  assert.equal(at, bytes.length);
  return { division: view.getUint16(12), tracks };
}

test('songMidi: every note, on its own track, at the tempo you\'d tap', () => {
  for (const name of ['town_042', 'battle_042', 'sea_120', 'lament_031']) {
    const s = score(name);
    const { division, tracks } = readMidi(songMidi(name, { loops: 2 }));
    const say = (e) => String.fromCharCode(...e.data);
    assert.equal(division, 96);
    const [head, ...parts] = tracks;
    const [beats, power] = head.find((e) => e.meta === 0x58).data;
    assert.equal(`${beats}/${2 ** power}`, s.meter);
    const [sharps, minor] = head.find((e) => e.meta === 0x59).data;
    assert.equal((sharps << 24) >> 24, s.signature);
    assert.equal(minor, s.mode === 'major' ? 0 : name === 'sea_120' ? minor : 1);
    const [x, y, z] = head.find((e) => e.meta === 0x51).data;
    const secondsPerTick = ((x << 16) | (y << 8) | z) / 1e6 / division;
    const marker = (word) => head.find((e) => e.meta === 6 && say(e) === word).t * secondsPerTick;
    const info = songInfo(name);
    assert.ok(Math.abs(marker('loopStart') - info.intro_s) < 0.01);
    assert.ok(Math.abs(marker('loopEnd') - s.seconds) < 0.01);
    const used = Object.values(s.parts).filter((p) => p.length);
    assert.equal(parts.length, used.length);
    const lead = parts.find((t) => say(t.find((e) => e.meta === 3)) === 'Lead');
    const on = lead.filter((e) => e.kind === 0x90);
    assert.equal(on.length, s.parts.lead.filter((n) => n.t < s.loopStart).length + 2 * s.parts.lead.filter((n) => n.t >= s.loopStart).length);
    assert.equal(on[0].a, s.parts.lead[0].m);
    for (const track of parts) {
      assert.equal(track.filter((e) => e.kind === 0x90).length, track.filter((e) => e.kind === 0x80).length, 'every note ends');
    }
  }
});

// --- the player ------------------------------------------------------------

class Param {
  constructor(v = 1) { this.value = v; this.log = []; }
  setValueAtTime(v, t) { this.value = v; this.log.push(['set', v, t]); }
  linearRampToValueAtTime(v, t) { this.log.push(['ramp', v, t]); }
  setTargetAtTime(v, t) { this.value = v; this.log.push(['to', v, t]); }
  cancelScheduledValues(t) { this.log.push(['cancel', t]); }
}
class Context {
  constructor() { this.currentTime = 0; this.state = 'running'; this.destination = {}; this.sources = []; }
  createBuffer(_, length, sampleRate) {
    const data = new Float32Array(length);
    return { length, sampleRate, duration: length / sampleRate, getChannelData: () => data };
  }
  createGain() { return { gain: new Param(), connect() {} }; }
  createStereoPanner() { return { pan: new Param(0), connect() {} }; }
  createBufferSource() {
    const s = { connect() {}, start(at, offset) { s.at = at; s.offset = offset; }, stop(at) { s.end = at; } };
    this.sources.push(s);
    return s;
  }
}

test('MusicPlayer: one band, changing songs on the beat', async () => {
  const context = new Context();
  const music = new MusicPlayer({ context, volume: 0.8 });
  assert.equal(music.current, null);
  assert.equal(music.position, null);

  const town = await music.play('town_42');
  assert.equal(music.current, 'town_042');
  const first = [...context.sources];
  assert.equal(first.length, 5);
  assert.equal(new Set(first.map((s) => s.at)).size, 1, 'all five start on the same sample');
  assert.ok(first.every((s) => s.loop && s.loopEnd > s.loopStart && s.loopStart > 0));

  context.currentTime = 10;
  await music.play('town_042');
  assert.equal(context.sources.length, 5, 'asking for the song that is playing changes nothing');

  await music.play('gameover_042', { fade: 0.4 });
  const next = context.sources.slice(5);
  assert.equal(next.length, 4, 'game over has no drums');
  const beat = town.beatTicks * town.secondsPerTick;
  const beats = (next[0].at - first[0].at) / beat;
  assert.ok(next[0].at >= 10 && next[0].at < 10.06 + beat + 1e-9, 'within a beat');
  assert.ok(Math.abs(beats - Math.round(beats)) < 1e-6, `came in ${beats.toFixed(3)} beats into the old song`);
  assert.ok(first.every((s) => Math.abs(s.end - (next[0].at + 0.45)) < 1e-9), 'the old band leaves once it has faded');

  context.currentTime = next[0].at + 3;
  assert.equal(music.position.seconds.toFixed(3), '3.000');
  await music.play('town_042', { from: 'where it left off', on: 'now' });
  const back = context.sources.at(-1);
  assert.ok(Math.abs(back.offset - (next[0].at - first[0].at)) < 1e-6, 'picks up where it was left');

  music.stop();
  assert.equal(music.current, null);
  music.stop(); // twice is fine
});

test('MusicPlayer: the last thing asked for wins', async () => {
  const context = new Context();
  const music = new MusicPlayer({ context, keep: 1 });
  const early = music.play('victory_003');
  const late = music.play('gameover_003');
  assert.equal(await early, null, 'overtaken while rendering');
  assert.equal((await late).name, 'gameover_003');
  assert.equal(music.current, 'gameover_003');

  const never = music.play('victory_004');
  music.stop();
  assert.equal(await never, null, 'stopped before it was ready');
  assert.equal(music.current, null);
  await assert.rejects(() => music.play('polka_001'), /isn't a song/);
});

test('MusicPlayer: intensity and volume while it plays, and nothing at all without Web Audio', async () => {
  const context = new Context();
  const music = new MusicPlayer({ context, intensity: 0 });
  await music.play('gameover_001');
  music.intensity = 5;
  assert.equal(music.intensity, 1, 'clamped');
  music.volume = -1;
  assert.equal(music.volume, 0);

  const silent = new MusicPlayer();
  silent.resume();
  assert.equal(await silent.play('town_001'), null, 'no AudioContext in Node');
  silent.stop();
  silent.intensity = 0.5;
});
