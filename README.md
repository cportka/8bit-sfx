# 8bit-sfx

**Version:** 1.2.0

**10,100 chip sound effects and 4,444 songs — synthesized on demand, not downloaded.**
There are no audio files in this package. Every effect is a deterministic function of its
name, so `render('kick_003')` produces the same samples in a browser, in Node, today and
in five years. Game SFX *and* musical sound design, every effect carrying a catalog
description so you can find what you need by reading instead of auditioning.
MIT licensed — use them in anything.

**Try the sounds: <https://cportka.github.io/8bit-sfx/>** — the whole library, synthesized live
in your browser as you click.<br>
**Try the songs: <https://cportka.github.io/8bit-sfx/songs.html>** — watch the score while it plays.

## Install & use

```sh
npm install 8bit-sfx
```

```js
import { SfxPlayer, render, renderWav, describe, effectNames } from '8bit-sfx';

// Play — no preloading, no fetching, nothing to bundle
const sfx = new SfxPlayer();
button.addEventListener('click', () => {
  sfx.resume();              // browsers gate audio on a user gesture
  sfx.play('kick_003');      // synthesized on first use, then cached
  sfx.play('bass_120', { volume: 0.8, rate: 1.0 });
});

describe('bass_120');        // "wobble bass — ramp LFO on amp gate, 8.6 Hz at A1"
render('snare_012');         // Float32Array, 22050 Hz mono — feed it anywhere
renderWav('rpg_levelup');    // Uint8Array: a complete .wav file, if you want a file
effectNames();               // all 10,100 names, no synthesis

// Some sounds last as long as something is happening
const hum = sfx.play('aura_005', { loop: true });   // a shield, up
sfx.stop(hum);                                      // and down, with a short fade
```

Dependency-free and build-free — pure ES modules, no bundler required, no assets to copy,
TypeScript types included. The package is a **500 kB download** (3.8 MB unpacked), most of it
the catalog. No audio ships. The songs are a separate import, so a game that only wants sounds
never loads them.

### API

| | |
|---|---|
| `render(name)` | `Float32Array` of samples in [-1, 1) at 22050 Hz |
| `renderPcm(name)` | `Uint8Array` of 8-bit unsigned PCM |
| `renderWav(name)` | `Uint8Array` containing a complete `.wav` file |
| `describe(name)` | the catalog blurb — what makes this effect different |
| `duration(name)` / `describeFull(name)` | length in seconds / full metadata entry |
| `effectNames()` / `CATEGORIES` / `COUNT` | the catalog's shape, without synthesizing |
| `categoryCharacter(cat)` | the one-line description of a category |
| `loadManifest()` | the prebuilt catalog: every effect's description, duration and loudness |
| `new SfxPlayer()` | Web Audio playback: `resume()`, `play(name, {volume, rate, when, loop})`, `stop(node, fade)`, `muted` |

### In a game

**Set levels from the catalog.** The library spans a wide loudness range, and a sound that
fires ten times a second has to sit far below a one-shot. Every catalog entry carries `peak`
and `rms`, so you can fix a mix without rendering anything:

```js
const { effects } = await loadManifest();
const shot = effects.find((e) => e.file === 'gun/gun_040.wav');
sfx.play('gun_040', { volume: 0.4 / shot.peak });   // peaks at 0.4, whatever it was
```

**Loops are marked.** Entries with `loop: true` repeat without a seam: all of `aura`, plus the
marching columns, chants and murmurs in `crowd` and the firing minigun in `gun`. Search the
catalog for "loop".

**Load it late.** The engine is code, so it can stay out of your first paint. Import it on the
first tap, which is when browsers allow sound anyway:

```js
addEventListener('pointerdown', async () => {
  const { SfxPlayer } = await import('8bit-sfx');
  sfx = new SfxPlayer();
  sfx.resume();
}, { once: true });
```

**Bring your own mixer.** `render(name)` returns plain samples; copy them into an `AudioBuffer`
and play them through whatever bus, panning and voice limits your game already has.

## Categories

Each category holds **202** effects, named `<category>_000` … `<category>_201`. (The one
exception is `rpg`: `rpg_000`–`rpg_173` plus the 28 ported sounds under their event names.)

### Game sounds

<!-- GAME-TABLE -->
| Category | Character |
|---|---|
| `jump` | rising square hops, snappy or floaty tails |
| `coin` | bright two-note pickup blips, classic coin grab |
| `laser` | fast downward zaps, clean or warbled pew |
| `explosion` | noise booms, dry cracks to sub-heavy rolling blasts |
| `powerup` | rising scale fanfares, bright pickup arpeggios |
| `hit` | blunt impacts, noise burst over a diving low thud |
| `blip` | tiny UI ticks and menu selects, crisp square clicks |
| `alarm` | alternating two-tone sirens, frantic to steady |
| `drone` | sustained bass hums, gentle to seasick wobble |
| `jingle` | short melodic stingers, 3-6 notes resolving upward |
| `ambient` | wind gusts, cricket chorus, cave drips, thunder, rain, shimmer pads |
| `ui` | menu clicks, hovers, toggles, dings, error buzzes, key ticks |
| `voice` | chip-speech babble, grunts, hums, laughs, gasps, sighs, hey! calls |
| `dog` | chip barks big and small, yips, whines, whimpers, growls, pants, howls |
| `zombie` | undead groans, moans, hisses, gurgles, rattling breath, snarls |
| `monster` | creature roars, screeches, snarls, chitter, stomps, flaps, squelches |
| `water` | drips, splashes, pours, streams, underwater blubs |
| `fire` | crackling campfires, ignition whooshes, torch flutter, sizzles, ember pops |
| `footstep` | steps on grass, gravel, stone, wood, snow, mud, puddles |
| `mech` | creaks, slams, latches, levers, switches, rattles, ratchets, key jangles |
| `person` | heartbeats, breaths, sneezes, snores, claps, gut growls |
| `rpg` | sword swings, spells, loot jingles, level-ups, warps, save chimes (174 generated + 28 ported) |
| `gun` | rifle cracks, pistols, shotguns, SMG bursts, minigun loops, reloads, dry clicks, ricochets |
| `zap` | energy shots under a tenth of a second, short enough for automatic fire |
| `smash` | crates bursting, planks splintering, glass, pots, barrels, rubble, bones, small dry pops |
| `whoosh` | doppler pass-bys, gate fly-throughs, arrows, sword swings, dashes, spins, swipes |
| `crowd` | marching columns, charges, battle cries, war chants, crowd roars, applause, ranks collapsing |
| `aura` | seamless loops for while it lasts: shields, engines, overheating, magic, poison, low health |

### Musical sound design

<!-- MUSIC-TABLE -->
| Category | Character |
|---|---|
| `kick` | tight chip kicks, 808 drops, gated and crushed thumps |
| `snare` | noise-and-tone backbeats, cracks, gated slams, rimshots, flams |
| `hihat` | crisp closed ticks, open sizzles, pedal chicks, metallic sheen |
| `tom` | tuned rack and floor toms, falling bends, roto rises, fills |
| `cymbal` | long crashes, pinging rides, ride bells, splashes, chinas, chokes |
| `perc` | tuned cowbells, blocks, claves, shakers, congas, agogo bells |
| `bass` | plucked and sustained chip bass, acid sweeps, wobbles, slaps |
| `sub` | 808 slides, deep drops, gated and growling sub-bass |
| `lead` | square and PWM chip leads, glides, licks, echoes, stabs |
| `pluck` | harp and marimba plucks, glassy mallets, muted stabs, octave doubles |
| `arp` | chord-tone arpeggio runs, octave jumps, glissandi, ratchets |
| `chord` | tuned chord stabs, power chords, wide voicings, gated chops |
| `bell` | struck bronze bells, tubular chimes, music-box tines, shimmer tails |
| `organ` | drawbar stacks, church pipes, rock bite, leslie swirl, percussive taps |
| `string` | bowed swells, tremolo and spiccato bowing, pizzicato, detuned ensembles |
| `brass` | chip brass stabs, fanfares, swells, muted buzz, section falls |
| `reed` | breathy chip flutes, hollow clarinet, nasal oboe, ocarina, pan pipes |
| `pad` | warm detuned beds, glassy stacks, dark slabs, filter sweeps, gated pulses |
| `riser` | noise sweeps, pitch glides, gated builds, drum rolls, filter falls |
| `impact` | cinematic booms, metallic slams, sub drops, braams, debris tails |
| `glitch` | buffer stutters, bitcrush bursts, tape stops, garbled data chirps |
| `vinyl` | crackle beds, needle drops, tape hiss, wow/flutter, static, motor hum |


The `rpg` category also contains the complete sound set of
[pixel-rpg](https://github.com/cportka/pixel-rpg) — 28 sounds ported exactly from that
game's Web Audio engine, keeping their event names (`rpg_levelup`, `rpg_menu-open`, …) and
the game's intended relative loudness in the catalog's `gain` field.

## Songs

```js
import { MusicPlayer } from '8bit-sfx/music';

const music = new MusicPlayer();
music.resume();                    // from a tap or a key press, like any web audio
music.play('town_042');            // composed, synthesized and looping
music.play('battle_042');          // the same tune, and it comes in on the beat
music.play('town_042', { from: 'where it left off' });
music.intensity = 0.5;             // chords, bass and tune; 1 is the whole band
music.stop();
```

A song's name is a style and a number. **The style decides how it's played** — tempo, harmony,
metre, drums, instruments — and **the number decides the tune**. So `town_042`, `battle_042` and
`lament_042` are one melody going through a story, and a number is a whole soundtrack:
`soundtrack(42)` lists it. Numbers run from 000 to 201 in each style, 4,444 songs in all, but the
part after the underscore can be anything: `sea_hollow creek` is a song too.

<!-- SONGS-TABLE -->
| Style | Character |
|---|---|
| `title` | main themes that stand up straight, with a big middle |
| `town` | friendly places to be: easy tempos, warm chords, light feet |
| `shop` | jaunty little swings for browsing shelves |
| `overworld` | setting-off music, brisk and open |
| `forest` | dappled and watchful, turning over the same few chords |
| `desert` | heat haze and hand drums, with the second note flattened |
| `snow` | cold, bright and quiet; bells with room around them |
| `sea` | rolling six-eight, half shanty and half horizon |
| `sky` | high, wide and weightless, with the fourth raised |
| `space` | slow orbits: long chords, small lights, not much ground |
| `cave` | drips, echoes and not enough light |
| `castle` | stone halls and counterpoint, organ and harpsichord |
| `haunt` | a waltz in a house that should be empty |
| `stealth` | low riffs and held breath |
| `puzzle` | ticking, tidy and a little pleased with itself |
| `battle` | fast and decisive, with the bass doing the running |
| `boss` | something large, in a scale that leans on you |
| `chase` | no time to look behind you |
| `victory` | the fanfare, then the part you count the loot to |
| `gameover` | eight or so quiet bars to think about what went wrong |
| `lament` | for the scene nobody skips |
| `credits` | everyone who made this, in order of appearance |

**In a game.** `play()` is safe to call every time a room is entered: asking for the song that's
already playing does nothing. A song takes a moment to render the first time (around half a second
on a laptop, a few seconds on a phone). That happens in short slices, so the game keeps running;
call `await music.prepare('battle_042')` while the level loads and it will start at once later.
`intensity` brings the band in one player at a time, and `position` gives the bar, beat and
section for anything that should move with the music. Pass `destination` to route it through your
own mixer.

**As files.** `songWav(name)` is a 44.1 kHz stereo WAV with loop points inside, which game engines
read; `songWav(name, { loops: 2 })` goes round twice and fades. `songMidi(name)` is a MIDI file
with a named track per part, so a song can be finished in Logic or anything else. From a terminal:

```sh
node scripts/generate.mjs --song town_042 battle_042     # writes a .wav and a .mid of each
```

| | |
|---|---|
| `new MusicPlayer({ volume, intensity, destination, keep })` | `play`, `prepare`, `stop`, `resume`, `volume`, `intensity`, `current`, `position` |
| `describeSong(name)` / `songInfo(name)` | what a song is: key, tempo, metre, chords, sections, length |
| `score(name)` | every note, as data |
| `renderSong(name)` / `renderStems(name)` | stereo samples, or the five parts separately, with loop points |
| `songWav(name, { loops, fade, intensity })` / `songMidi(name)` | files |
| `STYLES` / `songNames()` / `soundtrack(n)` | what there is |

**How they're written.** The tune is a shape (scale steps and a rhythm written out in three
metres), so it survives a change of key, mode or metre. The style brings hand-written chord
progressions, and the composer picks one that suits the tune, then finds the line closest to the
theme that sits well on those chords. Bass, accompaniment, a second voice and drums are written
around it. The drums are this library's own `kick`, `snare`, `hihat`, `tom`, `cymbal` and `perc`.

## Exporting WAV files (optional)

The library never needs files, but you can have them:

```sh
npm run generate                       # every effect -> sfx/<category>/<name>.wav
npm run catalog                        # just rebuild sfx/manifest.json
node scripts/generate.mjs --only kick_003 rpg_levelup
```

`sfx/*.wav` is git-ignored — it's an export, not a source. The testing page also has a ⬇
button on every row that exports that one effect. Only `sfx/manifest.json` (the catalog)
is committed and shipped.

## How it works

`src/dsp.js` holds the chip-synth primitives: a seeded xorshift PRNG, NES-style 15-bit LFSR
noise, square/triangle/sawtooth oscillators, and a 16-level amplitude quantizer that gives
the library its 4-bit-DAC voice. Each category in `src/generators/` is a small module that
draws its parameters from the PRNG, renders samples, and records what it chose — which is
where the descriptions come from, so they always describe the actual synthesis rather than
an intention. Because the PRNG is seeded from the effect's name, the whole library is
reproducible from under a megabyte of code.

That is tested, not assumed: `tests/golden.json` holds a digest of every category's audio, CI checks
all 10,100 sounds against it on three versions of Node, and the same digests have been matched in
Chrome, Firefox and WebKit.

## Stability

The exported functions, the manifest entry shape, and effect naming are covered by SemVer.
Effects only ever get appended — existing names keep their sound.

Songs are new in 1.2, and make one smaller promise for now: the same name gives the same song
within a version, but how songs *sound* may still be improved in a minor release. If a soundtrack
has to stay exactly as it is, export it.

## License

[MIT](LICENSE) — free for commercial and non-commercial use, attribution appreciated but
not required.
