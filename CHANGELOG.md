# Changelog

All notable changes to this project are documented here. The format follows Keep a Changelog
(https://keepachangelog.com) and the project uses Semantic Versioning (https://semver.org).
Every change bumps the version and adds an entry below.

## [1.2.0] - 2026-12-25

### Added

- **Songs.** `import { MusicPlayer } from '8bit-sfx/music'`, then `music.play('town_042')`.
  4,444 of them, in 22 styles (`title`, `town`, `shop`, `overworld`, `forest`, `desert`, `snow`,
  `sea`, `sky`, `space`, `cave`, `castle`, `haunt`, `stealth`, `puzzle`, `battle`, `boss`, `chase`,
  `victory`, `gameover`, `lament`, `credits`), composed and synthesized from their names like
  everything else here.
  - **The number is the tune.** `town_042`, `battle_042` and `lament_042` share a melody, so one
    number is a soundtrack. Anything works after the underscore, not only numbers.
  - **They loop without a seam**, echoes included, after an intro that plays once.
  - **They change with the action.** A new song comes in on the old one's next beat, `intensity`
    brings the band in one player at a time, and a song can pick up where it left off.
  - **They leave.** `songWav()` writes a WAV with loop points inside; `songMidi()` writes a MIDI
    file with a track per part, its key signature, and markers at the loop points.
  - The drums are this library's own.
- **[A page to hear them on](https://cportka.github.io/8bit-sfx/songs.html)**, which draws the
  score as it plays.
- `node scripts/generate.mjs --song NAME…` writes a `.wav` and a `.mid`.

How songs sound may still be improved in a minor release; see Stability in the README.

### Fixed

- `SfxPlayer.resume()` now wakes Safari after a phone call or a lock screen. Safari calls that
  state `interrupted`, and only `suspended` was being handled, so sound stayed off.
- Testing page: asks iPhones to play even in silent mode (Safari 16.4 and later).

## [1.1.0] - 2026-12-24

Everything [Forward Ho!](https://github.com/cportka/forward-ho) had to settle for something
adjacent on (#8). **No sound you already use has changed**: all 8,888 were compared with 1.0.0.

### Added

- **Six game categories, 1,212 sounds, taking the library to 10,100 across 50:**
  - **`gun`** — rifle cracks, pistol pops, shotgun blasts (some with the pump after), cannon,
    SMG bursts, suppressed shots, a minigun in three parts (spin-up, seamless firing loop,
    spin-down), bolt cycles, magazine reloads, the dry click on empty, ricochets, shell casings.
    Dry rifle and pistol shots run from 35 to 127 ms; others carry a room or an open-air echo.
  - **`zap`** — energy shots, all under a tenth of a second (28–83 ms), so a weapon firing every
    75 ms gets separate shots instead of a wash.
  - **`smash`** — crates bursting, planks splintering, sticks, glass, pots, barrels, rubble,
    bones, scrap, and small dry explosion pops between 0.15 and 0.3 s.
  - **`whoosh`** — pass-bys with a worked-out doppler drop, gate fly-throughs, jets, arrows,
    swings, swishes, dashes, spins, swipes.
  - **`crowd`** — marching columns, charges, war chants and murmurs as seamless loops; battle
    cries, roars, cheers, applause, boos, gasps and ranks collapsing.
  - **`aura`** — 202 seamless loops for while something lasts: shields, overheating, energy
    fields, engines, thrusters, full charge, magic, poison, burning, electricity, low health,
    portals.
- **Loudness in the catalog.** Every entry has `peak` and `rms`, measured on what `render()`
  returns, so a mix can be set without rendering first.
- **Loops.** `loop: true` on catalog entries built to repeat without a seam (315 of them),
  `play(name, { loop: true })`, and `stop(node, fade)`, which fades rather than clicks.
- **TypeScript types**, checked against TypeScript 4.7 to 7.1. Projects without the DOM library
  work too.
- **README notes for games**: levels from the catalog, loading late, using your own mixer.
- **Testing page**: loops play as loops (click again to stop) and have their own filter.
- **Publishing from GitHub.** Publishing a GitHub Release now publishes to npm
  (`.github/workflows/publish.yml`), once npm has been told to trust this repository. The
  one-time setup is in `docs/npm-package-info.md`. Publishing from a laptop works as before.

### Changed

- **The promise that names keep their sound is now enforced.** `tests/golden.json` holds a digest
  of every category's audio, the 44 published ones taken from the 1.0.0 code itself. CI checks
  every sound on Node 18, 20 and 24.
- The `validate` workflow fails if the test runner is missing, instead of passing.

### Fixed

- Testing page: the link in the footer was dark blue on near-black (1.95:1 contrast), and the
  search box had no label for screen readers.

## [1.0.0] - 2026-08-02

The first stable release — and a change of substance: **effects are now synthesized on
demand instead of shipped as audio files.**

### Changed — the engine is JavaScript, and the package is a 377 kB download

- **Sounds are generated on the fly, in the browser or in Node.** The synthesis engine was
  rewritten from Python to JavaScript (`src/dsp.js` + `src/generators/*.js`), so
  `render('kick_003')` produces its samples wherever it runs. The npm package no longer
  contains a single `.wav`: a **377 kB download / 3.0 MB unpacked** (engine plus catalog),
  where shipping 8888 effects as audio would have been ~130 MB.
- **WAV export is now optional** (`npm run generate`), and `sfx/*.wav` is git-ignored.
  `sfx/manifest.json` — the catalog of names, descriptions, and durations — is still
  committed and shipped, so browsing 8888 effects never needs synthesis.
- **The Python generator is retired.** There is exactly one implementation of every sound,
  so the two can no longer drift; `scripts/generate.mjs` exports WAVs *using* that engine.
- **Nothing you already had changed.** The JS PRNG is bit-identical to the Python one, and
  every generator that existed in 0.4.1 was verified against its published WAVs: all 22 of
  those categories reproduce **byte-for-byte** across every effect, ported game sounds
  included. (The other 22 categories are new in this release.) Getting there
  required matching a subtlety — Python's `round()` is round-half-to-even, and after the
  16-level crush every sample lands exactly on a `.5` tie, so `Math.round` would have
  shifted half the bytes in every file by one step.
- **`powerup`, `fire` and `jingle` descriptions now tell all 202 variations apart.** Those
  describers only had to separate 100 effects before, so at 202 they collapsed up to a third
  onto identical wording. They now read the sound the way a buyer hears it — key and top
  note, melodic shape, closing interval, pace, pulse width, crackle density — for 200-202
  unique blurbs each (8629 of 8888 across the library). Audio is untouched: the tags behind
  the new wording are derived from draws the generators already made.

### Added

- **22 musical sound-design categories** (202 each): `kick`, `snare`, `hihat`, `tom`,
  `cymbal`, `perc`, `bass`, `sub`, `lead`, `pluck`, `arp`, `chord`, `bell`, `organ`,
  `string`, `brass`, `reed`, `pad`, `riser`, `impact`, `glitch`, `vinyl` — a full drum kit,
  pitched instruments, and transition/texture material for building tracks, not just game
  events. Pitched effects report their musical note (e.g. `C3`) in the description.
- **8888 effects across 44 categories**, uniformly 202 per category (asserted by the suite).
  Every category grew from 100 to 202: indices `000`–`099` keep exactly the sound they had.
- **The last four pixel-rpg sounds** — `xp`, `levelup`, `door`, `clock` — completing the
  ported set at 28 and closing the porting backlog (#4).
- **API:** `render()` (Float32Array), `renderPcm()`, `renderWav()` (a complete .wav),
  `describe()`, `duration()`, `describeFull()`, `effectNames()`, `categoryCharacter()`,
  `COUNT`, `CATEGORIES`/`GAME_CATEGORIES`/`MUSIC_CATEGORIES`. `SfxPlayer` now synthesizes
  rather than fetching — `play()` works with no preloading at all.
- **Testing page:** opens on an **All** view over the whole library (searchable by name and
  description), category chips grouped game/music, live in-browser synthesis, and a **⬇ per
  effect that exports that one sound as a `.wav`**.

### Breaking

- `SfxPlayer.load()` no longer fetches (it just warms the synthesis cache); `play()` works
  without it. `soundUrl()` still resolves a path but the package ships no `.wav` files, so it
  only resolves against an exported directory. Consumers that read `loadManifest()` — the
  shape is unchanged — are unaffected.
- Requires a runtime with ES modules and `TextEncoder` (Node 18+, any modern browser).

## [0.4.1] - 2026-08-01

### Added
- Funding metadata: `.github/FUNDING.yml` (GitHub Sponsors, Buy Me a Coffee, Venmo,
  BTC/ETH) and the matching `funding` field in `package.json`, which npm surfaces via
  `npm fund` once the package is published.

### Fixed
- `docs/npm-package-info.md`: the publish guide now covers npm's `E403 … Two-factor
  authentication or granular access token with bypass 2fa enabled is required` refusal —
  the registry requires 2FA on the account (or a granular token with 2FA bypass) before
  any publish; documented both remedies step by step. A publish that failed with E403
  did not consume the version number.

### Changed
- Testing page: category chips now show just the category name, and the selected
  category (or a search) renders as a clean table — play button, effect name,
  full-width readable description, duration — instead of button soup. Clicking a
  category no longer auto-plays a random sample.

## [0.4.0] - 2026-07-30

### Added
- **Per-effect catalog descriptions**: every generator now records its synthesis decisions
  (`rng.tags`) and a per-category describer turns them into a short, distinctive
  `description` field in the manifest — derived from the actual parameters (sub-style,
  pitches, counts, textures), so users can pick sounds by reading instead of auditioning.
  The 24 ported game sounds carry hand-written descriptions. Shown as tooltips and in the
  playback status on the testing page, and searchable there.
- **`person` category** (100 effects): human body foley — heartbeats, breathing, sneezes,
  coughs, snores, yawns, gulps, chewing, claps, finger snaps, shivers, stomach growls —
  distinct from `voice` (which stays vocal: babble, grunts, laughs, sighs).
- **`rpg` category grown to 100**: 76 new RPG-mechanics staples (swords, bows, spell
  casts, heals, potions, level-ups, quest stingers, loot jingles, chests, shields, traps,
  teleports, game-over stings, save chimes) alongside the 24 ported game sounds.
- `docs/npm-package-info.md`: the package's npm status (name free, not yet published) and
  the update/publish playbook.

### Changed
- **Renamed the `pixelrpg` category to `rpg`** (files `rpg/rpg_<name>.wav`). Consumers
  filtering on `category === 'pixelrpg'` must switch to `'rpg'`; the ported sounds'
  `label` fields are unchanged. All other 0.3.0 categories are byte-identical.

## [0.3.0] - 2026-07-30

### Added
- 1000 new effects in 10 new categories — ambient, ui, voice, dog, zombie, monster, water,
  fire, footstep, mech — bringing the library to 2000 generated effects plus the ported set.
- The `pixelrpg` set: all 24 sounds from cportka/pixel-rpg's `src/audio/sfx.js`, rendered by an
  exact Python port of its Web Audio engine semantics (linear-swept oscillators, exponential
  gain ramps, LCG noise — emulated in float64 so the stream matches browsers bit-for-bit —
  through a swept Q=1 bandpass), at full 8-bit resolution. Each entry carries a `gain` field
  preserving the game's intended cross-sound loudness balance.
- npm packaging: `package.json` (name `8bit-sfx`, `exports` for the API, manifest, and raw
  wavs) and a dependency-free ESM API in `src/index.js` — `loadManifest()`, `soundUrl()`, and a
  Web Audio `SfxPlayer` — working in browsers and Node without a build step.
- `tests/api.test.mjs`: node --test suite for the JS API, auto-discovered by the runner.
- `index.html`: an in-browser sound-testing page served by GitHub Pages from `main` —
  browse every category, search, and click to play. The manifest now carries a `version`
  stamp (from `package.json`) shown on the page and asserted by the JS tests.

### Changed
- Version source of truth moved from the bare `VERSION` file (removed) to `package.json`.

## [0.2.0] - 2026-07-30

### Added
- The sound library itself: 1000 deterministic 8-bit sound effects (10 categories × 100
  variations) as 8-bit unsigned mono WAV at 22050 Hz, generated NES-style by the new
  stdlib-only `scripts/generate_sfx.py`, indexed by `sfx/manifest.json`.
- Test case `tests/cases/sfx-library.sh`: manifest/file agreement, WAV format and
  audibility checks, and a byte-for-byte generator-determinism spot-check.
- README: category table, regeneration instructions, and a standalone-use/forking note.

## [0.1.0] - 2026-07-30

### Added
- Initial scaffold via repo-bootstrap (Portka standard): branch-per-change workflow, an enforced
  SemVer version sync, a basic test suite, and CI.
