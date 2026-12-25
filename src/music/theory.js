// The theory the composer leans on: chords read from roman numerals, the scale
// that goes with each one, smooth voicings, and fitting a tune to a harmony.
//
// Everything here is integers and plain arithmetic, so a score comes out the same
// on every machine. Pitches are MIDI numbers; `pc` is a pitch class, 0-11 from C.

/** Seven-note scales, as semitones above the tonic. */
export const MODES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  minor: [0, 2, 3, 5, 7, 8, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  'phrygian dominant': [0, 1, 4, 5, 7, 8, 10],
};

const DEGREE = { I: 0, II: 2, III: 4, IV: 5, V: 7, VI: 9, VII: 11 };

// Suffix -> intervals, for upper-case (major) and lower-case (minor) numerals.
const QUALITY = {
  '': [[0, 4, 7], [0, 3, 7]],
  7: [[0, 4, 7, 10], [0, 3, 7, 10]],
  maj7: [[0, 4, 7, 11], [0, 3, 7, 11]],
  6: [[0, 4, 7, 9], [0, 3, 7, 9]],
  add9: [[0, 4, 7, 14], [0, 3, 7, 14]],
  sus4: [[0, 5, 7], [0, 5, 7]],
  sus2: [[0, 2, 7], [0, 2, 7]],
  o: [[0, 3, 6], [0, 3, 6]],
  o7: [[0, 3, 6, 9], [0, 3, 6, 9]],
  '+': [[0, 4, 8], [0, 4, 8]],
};

const mod12 = (x) => ((x % 12) + 12) % 12;

/**
 * Read one roman numeral, relative to the tonic: `bVII`, `ii7`, `V/3` (third in the
 * bass), `#ivo`. Case gives major or minor, as on paper.
 */
export function parseChord(symbol) {
  const m = /^([b#]?)([ivIV]+)(maj7|add9|sus4|sus2|o7|o|\+|6|7)?(?:\/([357]))?$/.exec(symbol);
  if (!m) throw new Error(`8bit-sfx/music: can't read chord "${symbol}"`);
  const [, accidental, numeral, suffix = '', inversion] = m;
  const root = DEGREE[numeral.toUpperCase()] + (accidental === 'b' ? -1 : accidental === '#' ? 1 : 0);
  const minor = numeral === numeral.toLowerCase();
  const shape = QUALITY[suffix][minor ? 1 : 0];
  const bass = inversion ? shape[{ 3: 1, 5: 2, 7: 3 }[inversion]] : 0;
  return {
    symbol,
    root: mod12(root),
    bass: mod12(root + bass),
    tones: shape.map((s) => mod12(root + s)),
    // which way it bends the scale: flat-side chords pull notes down, sharp-side ones push up
    flat: accidental !== '#' && (accidental === 'b' || minor || suffix[0] === 'o'),
  };
}

// --- names -----------------------------------------------------------------
// The same black key is C# in A major and Db in F minor, and a chart that gets it
// wrong is hard to read. Keys take whichever spelling needs fewer sharps or flats;
// chords take their letter from their place in the key.

const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const NATURAL = [0, 2, 4, 5, 7, 9, 11];
/** How many steps round the circle of fifths each mode sits from the major key on the same note. */
const SHIFT = { lydian: 1, major: 0, mixolydian: -1, dorian: -2, minor: -3, phrygian: -4, 'phrygian dominant': -4 };
/** Every sensible name for each note, with its major key's sharps (+) or flats (-). */
const TONICS = [
  [['C', 0]], [['Db', -5], ['C#', 7]], [['D', 2]], [['Eb', -3], ['D#', 9]], [['E', 4]], [['F', -1]],
  [['F#', 6], ['Gb', -6]], [['G', 1]], [['Ab', -4], ['G#', 8]], [['A', 3]], [['Bb', -2], ['A#', 10]], [['B', 5]],
];

/** The best name for a key, and its signature: sharps positive, flats negative. */
export function nameKey(tonic, mode) {
  const [name, fifths] = TONICS[mod12(tonic)].reduce((a, b) => (Math.abs(b[1] + SHIFT[mode]) < Math.abs(a[1] + SHIFT[mode]) ? b : a));
  return { name, signature: fifths + SHIFT[mode] };
}

/** A pitch class written on a given letter: 1 on C is `C#`, on D is `Db`. */
function spell(letter, note) {
  const k = ((letter % 7) + 7) % 7;
  let bend = mod12(note - NATURAL[k]);
  if (bend > 6) bend -= 12;
  if (bend === 0) return LETTERS[k];
  if (bend === 1) return `${LETTERS[k]}#`;
  if (bend === -1) return `${LETTERS[k]}b`;
  // a double sharp or flat helps nobody: use the plain name
  return TONICS[mod12(note)][0][0];
}

/** `bVI` in G -> `Eb`; `V/3` in A -> `E/G#`. */
export function nameChord(chord, key) {
  const [, numeral, suffix = '', inversion] = /^[b#]?([ivIV]+)(maj7|add9|sus4|sus2|o7|o|\+|6|7)?(?:\/([357]))?$/.exec(chord.symbol);
  const tonicLetter = LETTERS.indexOf(key[0]);
  const tonic = NATURAL[tonicLetter] + (key[1] === '#' ? 1 : key[1] === 'b' ? -1 : 0);
  const letter = tonicLetter + Object.keys(DEGREE).indexOf(numeral.toUpperCase());
  const minor = numeral === numeral.toLowerCase() && suffix[0] !== 'o';
  const quality = { o: 'dim', o7: 'dim7' }[suffix] ?? suffix;
  const bass = inversion ? `/${spell(letter + Number(inversion) - 1, tonic + chord.bass)}` : '';
  return `${spell(letter, tonic + chord.root)}${minor ? 'm' : ''}${quality}${bass}`;
}

/** `'I V vi ii7,V7'` -> one entry per bar, each a list of the chords in that bar. */
export const parseProgression = (text) => text.trim().split(/\s+/).map((bar) => bar.split(',').map(parseChord));

/**
 * The scale to use over a chord: the song's mode, bent where the chord isn't in it.
 * Over V in a minor key the seventh goes up; over bVI in a major key the sixth and
 * third come down. Always seven notes, so scale steps still mean something.
 */
export function chordScale(mode, chord) {
  const scale = [...MODES[mode]];
  for (const tone of chord.tones) {
    if (scale.includes(tone)) continue;
    const above = scale.findIndex((s) => mod12(s - 1) === tone);
    const below = scale.findIndex((s) => mod12(s + 1) === tone);
    const spare = (i) => i >= 0 && !chord.tones.includes(scale[i]);
    // Lower the note above or raise the note below. The tonic can be raised (over VI7 it
    // has to be) but not lowered: that would leave the key without its home note.
    const down = spare(above) && scale[above] !== 0 ? above : -1;
    const up = spare(below) ? below : -1;
    const at = chord.flat ? (down >= 0 ? down : up) : (up >= 0 ? up : down);
    if (at >= 0) scale[at] = tone;
  }
  return scale.sort((a, b) => a - b);
}

/** Pitch of a scale step: 0 is the tonic, 7 the octave, -1 the note below. */
export function stepToMidi(tonic, scale, step) {
  const octave = Math.floor(step / 7);
  return tonic + 12 * octave + scale[step - 7 * octave];
}

/**
 * Close voicing of a chord, moving each voice as little as possible from the last
 * one. Three notes: sevenths give up their fifth, since the bass has the root.
 */
export function voice(chord, tonic, previous, low, high) {
  let pcs = chord.tones.map((t) => mod12(tonic + t));
  if (pcs.length > 3) pcs = [pcs[0], pcs[1], pcs[3]];
  let best = null;
  for (let base = low; base <= high; base++) {
    if (!pcs.includes(mod12(base))) continue;
    // stack the rest upward from each possible bottom note
    const rest = pcs.filter((p) => p !== mod12(base)).map((p) => base + mod12(p - base)).sort((a, b) => a - b);
    const notes = [base, ...rest];
    if (notes.at(-1) > high + 5) continue;
    const move = previous ? notes.reduce((sum, n, i) => sum + Math.abs(n - previous[Math.min(i, previous.length - 1)]), 0)
      : Math.abs(notes[1] - (low + high) / 2);
    // seconds at the bottom of a chord turn to mud
    const mud = notes[1] - notes[0] < 3 ? 3 : 0;
    if (!best || move + mud < best.cost) best = { cost: move + mud, notes };
  }
  return best.notes;
}

/**
 * Fit a tune to a harmony. Each note arrives with the pitch the theme wants; this
 * finds the line closest to it that also works: chord notes where the ear is
 * listening, passing notes only in passing, and no awkward jumps. It's a shortest
 * path (Viterbi) through the notes available at each point.
 *
 * @param {{want: number, strong: number, end?: boolean, tonic: number, chord: object, scale: number[]}[]} line
 *   `strong` runs 0 (in passing) to 1 (long, on the beat); `end` marks the last note of a phrase
 */
export function fitTune(notes, low, high) {
  // a note wanted outside the part's range is wanted an octave nearer
  const line = notes.map((n) => {
    let want = n.want;
    while (want > high) want -= 12;
    while (want < low) want += 12;
    return { ...n, want };
  });
  const options = line.map((n) => {
    const out = [];
    for (let p = Math.max(low, n.want - 5); p <= Math.min(high, n.want + 5); p++) {
      const pc = mod12(p - n.tonic);
      if (!n.scale.includes(pc)) continue;
      const inChord = n.chord.tones.includes(pc);
      // a note a semitone above a chord note is the one that really hurts when held
      const rub = !inChord && n.chord.tones.includes(mod12(pc - 1));
      const far = Math.abs(p - n.want);
      let cost = far * 1.1 + (far > 2 ? (far - 2) * 0.9 : 0);
      if (!inChord) cost += 0.4 + n.strong * (rub ? 9 : 5);
      // over a major seventh chord the root sits right against the seventh
      if (pc === n.chord.root && n.chord.tones.includes(mod12(pc - 1))) cost += n.strong * 5;
      if (n.end) {
        // phrases come to rest on the root or third of the chord; the fifth will do
        const place = n.chord.tones.indexOf(pc);
        cost += place < 0 ? 12 : place === 0 || place === 1 ? 0 : 1.2;
      }
      out.push({ p, cost, inChord });
    }
    return out;
  });

  let paths = options[0].map((o) => ({ total: o.cost, line: [o] }));
  for (let i = 1; i < line.length; i++) {
    const wanted = line[i].want - line[i - 1].want;
    paths = options[i].map((o) => {
      let best = null;
      for (const path of paths) {
        const from = path.line[i - 1];
        const jump = o.p - from.p;
        const size = Math.abs(jump);
        let cost = path.total + o.cost;
        if (Math.sign(jump) !== Math.sign(wanted)) cost += 2.4; // keep the theme's shape
        if (size > 7) cost += (size - 7) * 1.2;
        if (size === 6 || size === 10 || size === 11) cost += 2.2;
        if (!from.inChord && size > 2) cost += 3.2; // a passing note has to pass to somewhere
        if (!best || cost < best.total) best = { total: cost, line: path.line };
      }
      return { total: best.total, line: [...best.line, o] };
    });
  }
  return paths.reduce((a, b) => (b.total < a.total ? b : a)).line.map((o) => o.p);
}
