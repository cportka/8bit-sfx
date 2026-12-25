// The clothes. Each style says how fast, in what mode and metre, over which chords,
// with which accompaniment, drums and sounds. The tune comes from the theme.
//
// Progressions are eight bars of roman numerals, one chord per bar (a comma puts two
// in a bar). They are written out rather than generated: harmony is where a random
// choice is most obviously random. The composer picks whichever of them suits the
// theme best, so there are more songs here than progressions.
//
// Patterns are one bar in sixteenths: sixteen characters in 4/4, twelve in 3/4 and 6/8.
//   chords  0-9 a note of the chord (3 and up continue into the next octave), x all of it
//   bass    R root, 3 third, 5 fifth, 8 octave, 7 the note below, A a step towards the next root
//   drums   X hard, x normal, o soft
//   .       carry on      _ stop

const lines = (text) => text.trim().split('\n').map((l) => l.trim());

// --- harmony ---------------------------------------------------------------

export const HARMONY = {
  bright: {
    a: lines(`
      I I IV V I vi V I
      I V vi IV I V V7 I
      I IV V I vi IV V I
      I iii IV V vi IV V I
      I V/3 vi I/5 IV I/3 V I
      I vi ii V I vi V7 I
      I IV I V I IV V I`),
    b: lines(`
      vi iii IV I vi iii ii V
      IV V iii vi ii V IV V
      ii V iii vi ii V V7 V7
      vi V IV V vi V ii V
      IV I/3 ii vi IV I/3 ii V`),
  },
  warm: {
    a: lines(`
      Imaj7 vi7 ii7 V7 Imaj7 vi7 V7 I
      I V/3 vi iii IV I/3 V I
      I iii IV I/3 ii vi V I
      I IVmaj7 I IVmaj7 vi ii V I
      Imaj7 IVmaj7 iii7 vi7 ii7 V7 IV I
      I V vi iii IV I V I
      I I7 IV iv I/5 vi V7 I
      I iii7 vi IV ii V7 IV I`),
    b: lines(`
      IV iv I vi ii II7 V V7
      vi iii IV I vi iii ii V
      IV V iii7 vi7 ii7 V7 IV V
      ii7 V7 iii7 vi7 IV iv I/5 V
      IV I/3 ii vi IV I/3 bVII V`),
  },
  heroic: {
    a: lines(`
      I bVII IV I I bVII V I
      I V/3 bVII IV I V bVI,bVII I
      I IV bVII I vi IV bVII I
      I V vi IV I V bVI,bVII I
      I iii IV V I iii bVII I
      I Isus4 I bVII IV I/3 V I
      I IV I/3 bVII IV I V I`),
    b: lines(`
      bVI bVII I I bVI bVII V V
      vi IV I V vi IV bVII V
      bIII bVII IV I bIII bVII IV V
      vi vi iii iii IV IV Vsus4 V
      bVI bIII bVII I bVI bIII bVII V`),
  },
  floating: {
    a: lines(`
      I II I II vi II V I
      Imaj7 II Imaj7 II vi7 II V I
      I V II vi I V II I
      Imaj7 Vmaj7 vi7 II Imaj7 Vmaj7 II I
      I I II II vii vii V I
      I vii vi V I II V I`),
    b: lines(`
      vi II V I vi II V V
      iii vi II V iii vi II V
      V II vi I V II vi V
      vi vi V V II II V V`),
  },
  dorian: {
    a: lines(`
      i IV i IV i IV bVII i
      i bVII IV i i bVII IV i
      i ii bIII IV i ii bVII i
      i7 IV7 i7 IV7 bIII bVII IV i
      i v bVII IV i v IV i
      i i IV IV bVII bVII IV i`),
    b: lines(`
      bIII bVII IV i bIII bVII IV v
      bVII IV bIII bVII bVII IV v v
      IV i IV i IV bVII ii v
      bVII bVII i i bVII bVII IV IV`),
  },
  driving: {
    a: lines(`
      i bVI bIII bVII i bVI V i
      i bVII bVI V i bVII V i
      i iv bVII bIII bVI iv V i
      i i bVI bVII i i bVI,bVII i
      i v bVI bIII iv i V i
      i bIII bVII iv i bIII V i
      i bVI iv V i bVI bVII i`),
    b: lines(`
      bVI bVII i i bVI bVII V V
      iv bVII bIII bVI iv i V V
      bIII bVII iv i bIII bVII V V
      bVI bIII bVII iv bVI bIII V V7
      iv i V i iv i bVI V`),
  },
  gothic: {
    a: lines(`
      i V i iv i V bVI,V i
      i iv V i bVI iv V i
      i iv bVII bIII bVI iio V7 i
      i i iv iv V V7 i i
      i bVI iv V i bVI V7 i
      i V/3 bIII/5 IV/3 bVI i/5 V i`),
    b: lines(`
      bIII bVII bVI V bIII bVII iv V
      bVI bVII bIII i iv iio V V7
      iv bVII bIII bVI iio V i V
      iv iv i i bVI bVI V V7`),
  },
  uncanny: {
    a: lines(`
      i bVI i bVI i bVI iio,V i
      i bII i bII iv i bII i
      i iio i V i iio V i
      i #ivo i #ivo iv i V i
      i bV i bV iv bII V i
      i bvi i bvi iv bII V i`),
    b: lines(`
      bVI bII V i bVI bII V V7
      iv bVI i bII iv bVI V V
      bII bII i i bII bII V V
      bvi bvi i i bII bII V V7`),
  },
  menace: {
    a: lines(`
      i i bII bII i i V i
      i bII i bII i bII bIII,bII i
      i i bVI bVI bII bII V i
      i bVI bII V i bVI bII i
      i i bIII bII i i bII i
      i bII bIII bII i bII V i`),
    b: lines(`
      bVI bVI bII bII iv iv V V
      iv i bII i iv i V V
      bII bIII bII i bII bIII V V
      bVI bvii i bII bVI bvii V V`),
  },
  dunes: {
    a: lines(`
      I I bII bII I I bvii I
      I bII I bII iv bII I I
      I I iv bII I bvii bII I
      I bII bvii I iv I bII I
      I iv I bII I iv bII I`),
    b: lines(`
      iv bII I I iv bII bvii bII
      bVI bII iv I bVI bII bvii bII
      iv iv I I bII bII bvii bII`),
  },
  swing: {
    a: lines(`
      I6 VI7 ii7 V7 I6 VI7 ii7,V7 I6
      I6 #Io7 ii7 V7 I6 VI7 ii7,V7 I6
      I6 I7 IV6 #ivo7 I/5 VI7 ii7,V7 I6
      I6 I6 II7 II7 ii7 V7 I6,VI7 ii7,V7
      iii7 VI7 ii7 V7 I6 vi7 ii7,V7 I6`),
    b: lines(`
      III7 III7 VI7 VI7 II7 II7 V7 V7
      IV6 #ivo7 I/5 VI7 II7 II7 ii7 V7
      IV6 iv6 iii7 VI7 ii7 V7 I6,VI7 ii7,V7
      vi7 II7 vi7 II7 ii7 ii7 V7 V7`),
  },
  grieving: {
    a: lines(`
      i bVII bVI V i bVII V i
      i v bVI bIII iv i V i
      i iv i V bVI iv V i
      i bVI bIII bVII iv i V i
      i V/3 bVI iv i/5 V i i
      i iv bVII bIII bVI iio V i`),
    b: lines(`
      bIII bVII iv i bVI bIII iv V
      bVI bIII iv i bVI bIII Vsus4 V
      iv bVII bIII bVI iio V iv V
      bVI bVII i v bVI bVII Vsus4 V`),
  },
  adrift: {
    a: lines(`
      i i bVI bVI i i bIII bVII
      i v i v bVI bVII i i
      i bVI bIII bIII i bVI iv i
      i7 i7 iv7 iv7 bVI bVI v7 i7
      i bIII bVII IV i bIII bVI i`),
    b: lines(`
      bVI bVI bIII bIII iv iv v v
      iv i bVI bIII iv i bVII bVII
      bVI bVII i v bVI bVII iv v`),
  },
};

// --- accompaniment ---------------------------------------------------------

export const CHORDS = {
  '4/4': {
    pad: 'x...............',
    swell: 'x.......x.......',
    stabs: '__x___x___x___x_',
    comp: 'x..x__x___x_x___',
    pump: 'x_x_x_x_x_x_x_x_',
    chug: 'x_xxx_xxx_xxx_xx',
    oompah: '____x_______x___',
    charleston: 'x_____x_________',
    alberti: '0.2.1.2.0.2.1.2.',
    rolling: '0.1.2.3.4.3.2.1.',
    climbing: '0.1.2.1.3.2.1.2.',
    cascade: '4.3.2.1.3.2.1.0.',
    flutter: '0120120120120120',
    weave: '0213021302130213',
    sparse: '0.....1...2.....',
    toll: '2.......0.......',
    pluck: '0__1__2__1__2_1_',
  },
  '3/4': {
    pad: 'x...........',
    waltz: '____x___x___',
    lilt: '____x_x_x___',
    rolling: '0.1.2.3.2.1.',
    climbing: '0.1.2.1.2.3.',
    toll: '2.......0...',
    flutter: '012012012012',
    pluck: '0__1__2__1__',
  },
  '6/8': {
    pad: 'x...........',
    rolling: '0.1.2.3.2.1.',
    climbing: '0.2.1.2.3.2.',
    sway: 'x_____x___x_',
    strum: '____x_____x_',
    flutter: '012101210121',
    sparse: '0.....2...1.',
  },
};

export const BASS = {
  '4/4': {
    long: 'R...............',
    half: 'R.......5.......',
    two: 'R..._...5..._...',
    bounce: 'R..._.R.5..._.A.',
    eighths: 'R.R.R.R.R.R.R.A.',
    pushed: 'R_R_R_R_R_R_5_A_',
    gallop: 'R_RRR_RRR_RRR_AA',
    octaves: 'R_8_R_8_R_8_A_8_',
    tresillo: 'R..R..R.R..R..5.',
    synco: 'R..R__R___R_A___',
    walk: 'R...3...5...A...',
    stroll: 'R...5...8...A...',
    riff: 'R_R_7_R_3_R_7_A_',
    prowl: 'R___R_3___R_7_A_',
    pulse: 'R_______R_______',
    march: 'R___5___R___5_A_',
  },
  '3/4': {
    long: 'R...........',
    waltz: 'R..._...____',
    walk: 'R...3...5...',
    stroll: 'R.......A...',
    pulse: 'R___R___R___',
  },
  '6/8': {
    long: 'R...........',
    half: 'R.....5.....',
    jig: 'R...R.5...A.',
    bounce: 'R___R_R___5_',
    pulse: 'R_____R_____',
  },
};

// Each groove is a set of lines; the kit decides what a "kick" or a "tick" sounds like.
export const GROOVES = {
  '4/4': {
    soft: { kick: 'x.......x.......', rim: '....o.......o...', hat: 'o...o...o...o...' },
    stroll: { kick: 'x.......x.o.....', rim: '....x.......x...', hat: 'x.o.x.o.x.o.x.o.' },
    pop: { kick: 'X......xx.......', snare: '....X.......X...', hat: 'x.o.x.o.x.o.x.o.' },
    push: { kick: 'X..x..x...x.....', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.', open: '..............o.' },
    parade: { kick: 'X.......X.......', snare: 'x..oX.o.x..oX.oo', hat: '....o.......o...' },
    shuffle: { kick: 'x.......x.......', rim: '....x.......x...', hat: 'x...x.o.x...x.o.' },
    four: { kick: 'X...X...X...X...', snare: '....X.......X...', hat: 'o...o...o...o...', open: '..o...o...o...o.' },
    drive: { kick: 'X.x...x.X.x...x.', snare: '....X.......X...', hat: 'x.o.x.o.x.o.x.o.' },
    // fast styles are written at half speed, so the backbeat falls on every eighth
    race: { kick: 'X...x...X.x.x...', snare: '..X...X...X...X.', hat: 'x.x.x.x.x.x.x.x.' },
    stampede: { kick: 'X.xxx.xxX.xxx.xx', snare: '..X...X...X...X.', hat: 'x...x...x...x...' },
    storm: { kick: 'X.x.X.x.X.x.X.xx', snare: '..X...X...X..oX.', hat: 'xoxoxoxoxoxoxoxo' },
    ritual: { kick: 'X...x...X...x.x.', tom: 'x..o..x.o..x..oo', snare: '....X.......X...' },
    caravan: { kick: 'x.......x.......', conga: 'x..o..x.o.x...o.', shaker: 'o.x.o.x.o.x.o.x.' },
    creep: { kick: 'x.....x.........', rim: '....x..........o', hat: 'o...o...o...o...' },
    clockwork: { block: 'x..o..x...x.o...', shaker: 'o...o...o...o...', kick: 'x.......x.......' },
    drift: { kick: 'x.........o.....', rim: '........o.......', shaker: 'o...o...o...o...' },
    drip: { block: 'o......o........', kick: 'x...............' },
  },
  '3/4': {
    waltz: { kick: 'x...........', rim: '....o...o...', hat: 'o...o...o...' },
    dance: { kick: 'X...........', snare: '....o...x...', hat: 'x.o.x.o.x.o.' },
    dread: { kick: 'X.......o...', block: '....o...o...' },
    glide: { kick: 'x...........', shaker: 'o...o...o...' },
  },
  '6/8': {
    lilt: { kick: 'x.....o.....', rim: '......x.....', hat: 'x.o.o.x.o.o.' },
    jig: { kick: 'X.....X.....', snare: '....o.....x.', tambourine: 'x...o.x...o.' },
    glide: { kick: 'x...........', shaker: 'o.o.o.o.o.o.' },
    haul: { kick: 'X.....x.....', snare: '......X...o.', hat: 'x...o.x...o.' },
  },
};

// --- the styles ------------------------------------------------------------
//
// bpm      beats per minute as you'd tap it. `fast` styles are written at half speed.
// harmony  which bank of progressions
// form     sections: i intro, A tune, a tune with a second voice, B middle
// lead     three sounds; the theme always takes the same slot
// counter  what the fifth part does: thirds, answer, sparkle, canon, guide
// space    0-1, how much room the notes are in

export const STYLES = {
  title: {
    character: 'main themes that stand up straight, with a big middle',
    modes: ['major', 'mixolydian', 'major'], harmony: 'heroic', meters: ['4/4'], bpm: [98, 124],
    form: ['iAaBa'], chords: ['stabs', 'rolling', 'comp'], middle: ['swell', 'pad'], bass: ['synco', 'eighths', 'bounce'],
    groove: ['push', 'pop', 'parade'], kit: 'full', lead: ['pulse25', 'saw', 'pulse50'], chord: 'pulse12', low: 'tri', extra: 'pulse25',
    counter: ['thirds', 'guide'], space: 0.25,
  },
  town: {
    character: 'friendly places to be: easy tempos, warm chords, light feet',
    modes: ['major'], harmony: 'warm', meters: ['4/4', '4/4', '3/4'], bpm: [82, 106],
    form: ['AaBa', 'AaB'], chords: ['alberti', 'rolling', 'climbing', 'waltz', 'lilt'], middle: ['swell', 'pad', 'rolling'], bass: ['two', 'half', 'waltz', 'stroll'],
    groove: ['soft', 'stroll', 'waltz'], kit: 'small', lead: ['tri', 'pulse25', 'bell'], chord: 'pluck', low: 'tri', extra: 'bell',
    counter: ['answer', 'thirds'], space: 0.2,
  },
  shop: {
    character: 'jaunty little swings for browsing shelves',
    modes: ['major'], harmony: 'swing', meters: ['4/4'], bpm: [112, 138], swing: 0.3,
    form: ['AaBa', 'AABa'], chords: ['oompah', 'charleston', 'stabs'], middle: ['charleston', 'oompah'], bass: ['walk', 'stroll'],
    groove: ['shuffle'], kit: 'small', lead: ['pluck', 'pulse12', 'bell'], chord: 'pulse12', low: 'tri', extra: 'pluck',
    counter: ['answer'], space: 0.08,
  },
  overworld: {
    character: 'setting-off music, brisk and open',
    modes: ['major', 'mixolydian'], harmony: 'heroic', meters: ['4/4'], bpm: [122, 146],
    form: ['iAaBa', 'AaBa'], chords: ['comp', 'pump', 'rolling'], middle: ['swell', 'stabs'], bass: ['march', 'eighths', 'octaves', 'tresillo'],
    groove: ['parade', 'push', 'drive'], kit: 'full', lead: ['pulse25', 'pulse50', 'saw'], chord: 'pulse12', low: 'tri', extra: 'pulse50',
    counter: ['thirds', 'answer', 'guide'], space: 0.15,
  },
  forest: {
    character: 'dappled and watchful, turning over the same few chords',
    modes: ['dorian', 'dorian', 'lydian'], harmony: { dorian: 'dorian', lydian: 'floating' }, meters: ['6/8', '4/4'], bpm: [62, 78], bpm4: [88, 104],
    form: ['AaB', 'AaBa'], chords: ['rolling', 'climbing', 'weave'], middle: ['pad', 'sparse'], bass: ['long', 'half', 'pulse'],
    groove: ['lilt', 'glide', 'clockwork', 'drift'], kit: 'wood', lead: ['tri', 'pulse12', 'bell'], chord: 'pluck', low: 'tri', extra: 'bell',
    counter: ['sparkle', 'answer'], space: 0.45,
  },
  desert: {
    character: 'heat haze and hand drums, with the second note flattened',
    modes: ['phrygian dominant'], harmony: 'dunes', meters: ['4/4'], bpm: [92, 118],
    form: ['iAaB', 'AaBa'], chords: ['pluck', 'pad', 'flutter'], middle: ['pad', 'pluck'], bass: ['tresillo', 'pulse', 'synco'],
    groove: ['caravan'], kit: 'hand', lead: ['reed', 'pulse12', 'pluck'], chord: 'pluck', low: 'tri', extra: 'pulse12',
    counter: ['answer', 'guide'], space: 0.25,
  },
  snow: {
    character: 'cold, bright and quiet; bells with room around them',
    modes: ['major', 'lydian'], harmony: { major: 'warm', lydian: 'floating' }, meters: ['4/4', '3/4'], bpm: [68, 88],
    form: ['AaB', 'AB'], chords: ['rolling', 'climbing', 'toll'], middle: ['toll', 'pad'], bass: ['long', 'half', 'stroll'],
    groove: ['drift', 'glide'], kit: 'small', lead: ['bell', 'tri', 'bell'], chord: 'bell', low: 'tri', extra: 'bell',
    counter: ['sparkle', 'answer'], space: 0.55, five: true,
  },
  sea: {
    character: 'rolling six-eight, half shanty and half horizon',
    modes: ['mixolydian', 'dorian', 'major'], harmony: { mixolydian: 'heroic', dorian: 'dorian', major: 'bright' }, meters: ['6/8'], bpm: [58, 80],
    form: ['AaBa', 'iAaB'], chords: ['strum', 'sway', 'rolling'], middle: ['sway', 'rolling'], bass: ['half', 'jig', 'bounce'],
    groove: ['jig', 'haul', 'lilt'], kit: 'hand', lead: ['reed', 'pulse25', 'tri'], chord: 'reed', low: 'tri', extra: 'pulse12',
    counter: ['thirds', 'answer'], space: 0.2,
  },
  sky: {
    character: 'high, wide and weightless, with the fourth raised',
    modes: ['lydian'], harmony: 'floating', meters: ['4/4'], bpm: [100, 124],
    form: ['iAaB', 'AaBa'], chords: ['cascade', 'rolling', 'weave'], middle: ['swell', 'cascade'], bass: ['long', 'octaves', 'half'],
    groove: ['four', 'soft', 'pop'], kit: 'small', lead: ['pulse50', 'tri', 'pulse25'], chord: 'pluck', low: 'tri', extra: 'bell',
    counter: ['sparkle', 'guide'], space: 0.45,
  },
  space: {
    character: 'slow orbits: long chords, small lights, not much ground',
    modes: ['minor', 'dorian'], harmony: { minor: 'adrift', dorian: 'dorian' }, meters: ['4/4'], bpm: [68, 94],
    form: ['AaB', 'AB'], chords: ['flutter', 'weave', 'rolling'], middle: ['pad', 'flutter'], bass: ['long', 'pulse'],
    groove: ['drift', 'creep'], kit: 'machine', lead: ['pulse50', 'bell', 'tri'], chord: 'pad', low: 'saw', extra: 'bell',
    counter: ['sparkle', 'guide'], space: 0.7,
  },
  cave: {
    character: 'drips, echoes and not enough light',
    modes: ['minor', 'phrygian', 'dorian'], harmony: { minor: 'adrift', phrygian: 'menace', dorian: 'dorian' }, meters: ['4/4'], bpm: [64, 86],
    form: ['AaB', 'AB'], chords: ['sparse', 'toll', 'pluck'], middle: ['pad', 'sparse'], bass: ['pulse', 'long', 'prowl'],
    groove: ['drip', 'creep'], kit: 'wood', lead: ['bell', 'tri', 'pulse12'], chord: 'pluck', low: 'tri', extra: 'bell',
    counter: ['sparkle', 'answer'], space: 0.8,
  },
  castle: {
    character: 'stone halls and counterpoint, organ and harpsichord',
    modes: ['minor'], harmony: 'gothic', meters: ['4/4', '3/4', '4/4'], bpm: [86, 112],
    form: ['AaB', 'AaBa'], chords: ['alberti', 'weave', 'rolling', 'climbing'], middle: ['pad', 'pump', 'waltz'], bass: ['walk', 'stroll', 'half'],
    groove: ['parade', 'soft', 'dance'], kit: 'full', lead: ['organ', 'pluck', 'pulse25'], chord: 'pluck', low: 'organ', extra: 'organ',
    counter: ['canon', 'guide'], space: 0.55,
  },
  haunt: {
    character: 'a waltz in a house that should be empty',
    modes: ['minor'], harmony: 'uncanny', meters: ['3/4', '3/4', '4/4'], bpm: [94, 126],
    form: ['AaB', 'AaBa'], chords: ['waltz', 'toll', 'pluck', 'lilt'], middle: ['pad', 'rolling'], bass: ['waltz', 'long', 'prowl'],
    groove: ['dread', 'creep'], kit: 'wood', lead: ['bell', 'pulse12', 'organ'], chord: 'pluck', low: 'tri', extra: 'saw',
    counter: ['guide', 'sparkle'], space: 0.6,
  },
  stealth: {
    character: 'low riffs and held breath',
    modes: ['minor', 'dorian'], harmony: { minor: 'driving', dorian: 'dorian' }, meters: ['4/4'], bpm: [88, 112],
    form: ['iAaB', 'AaB'], chords: ['charleston', 'sparse', 'stabs'], middle: ['pad', 'sparse'], bass: ['prowl', 'riff'],
    groove: ['creep', 'clockwork'], kit: 'machine', lead: ['pulse12', 'pluck', 'tri'], chord: 'pluck', low: 'pulse25', extra: 'pulse12',
    counter: ['answer'], space: 0.3,
  },
  puzzle: {
    character: 'ticking, tidy and a little pleased with itself',
    modes: ['major', 'dorian'], harmony: { major: 'bright', dorian: 'dorian' }, meters: ['4/4'], bpm: [98, 122],
    form: ['AaB', 'AaBa'], chords: ['weave', 'pluck', 'alberti'], middle: ['stabs', 'pluck'], bass: ['pulse', 'bounce', 'two'],
    groove: ['clockwork'], kit: 'wood', lead: ['pluck', 'pulse12', 'bell'], chord: 'pulse12', low: 'tri', extra: 'pluck',
    counter: ['answer', 'sparkle'], space: 0.15,
  },
  battle: {
    character: 'fast and decisive, with the bass doing the running',
    modes: ['minor', 'dorian', 'minor'], harmony: { minor: 'driving', dorian: 'dorian' }, meters: ['4/4'], bpm: [148, 176], fast: true,
    form: ['iAaB', 'iAaBa'], chords: ['flutter', 'pump', 'weave'], middle: ['stabs', 'pump'], bass: ['gallop', 'eighths', 'octaves'],
    groove: ['race', 'stampede'], kit: 'full', lead: ['pulse25', 'saw', 'pulse50'], chord: 'pulse12', low: 'tri', extra: 'pulse25',
    counter: ['thirds', 'answer'], space: 0.12,
  },
  boss: {
    character: 'something large, in a scale that leans on you',
    modes: ['phrygian', 'minor'], harmony: { phrygian: 'menace', minor: 'gothic' }, meters: ['4/4'], bpm: [140, 172], fast: true,
    form: ['iAaB', 'iAaBa'], chords: ['chug', 'flutter', 'pump'], middle: ['swell', 'chug'], bass: ['gallop', 'riff', 'pushed'],
    groove: ['storm', 'stampede', 'ritual'], kit: 'heavy', lead: ['saw', 'pulse50', 'pulse25'], chord: 'saw', low: 'saw', extra: 'organ',
    counter: ['guide', 'thirds'], space: 0.2,
  },
  chase: {
    character: 'no time to look behind you',
    modes: ['minor', 'dorian'], harmony: { minor: 'driving', dorian: 'dorian' }, meters: ['4/4'], bpm: [164, 190], fast: true,
    form: ['iAaB'], chords: ['flutter', 'weave', 'cascade'], middle: ['flutter', 'pump'], bass: ['octaves', 'gallop', 'eighths'],
    groove: ['race', 'storm'], kit: 'machine', lead: ['pulse12', 'pulse25', 'saw'], chord: 'pulse12', low: 'tri', extra: 'pulse50',
    counter: ['answer', 'thirds'], space: 0.1,
  },
  victory: {
    character: 'the fanfare, then the part you count the loot to',
    modes: ['major'], harmony: 'bright', meters: ['4/4'], bpm: [116, 138],
    form: ['fA', 'fAa'], chords: ['stabs', 'alberti', 'comp'], middle: ['stabs'], bass: ['bounce', 'march', 'two'],
    groove: ['parade', 'pop'], kit: 'full', lead: ['pulse25', 'pulse50', 'saw'], chord: 'pulse12', low: 'tri', extra: 'pulse25',
    counter: ['thirds', 'answer'], space: 0.2,
  },
  gameover: {
    character: 'eight or so quiet bars to think about what went wrong',
    modes: ['minor'], harmony: 'grieving', meters: ['4/4', '3/4'], bpm: [62, 80],
    form: ['A'], chords: ['sparse', 'toll', 'rolling'], middle: ['pad'], bass: ['long', 'stroll'],
    groove: [], kit: 'small', lead: ['tri', 'pulse50', 'bell'], chord: 'pluck', low: 'tri', extra: 'bell',
    counter: ['guide'], space: 0.6,
  },
  lament: {
    character: 'for the scene nobody skips',
    modes: ['minor'], harmony: 'grieving', meters: ['4/4', '3/4'], bpm: [58, 76],
    form: ['AB', 'AaB'], chords: ['rolling', 'climbing', 'pad'], middle: ['pad', 'climbing'], bass: ['long', 'half', 'stroll'],
    groove: [], kit: 'small', lead: ['tri', 'reed', 'pulse50'], chord: 'pluck', low: 'tri', extra: 'tri',
    counter: ['guide', 'thirds'], space: 0.6,
  },
  credits: {
    character: 'everyone who made this, in order of appearance',
    modes: ['major', 'major', 'mixolydian'], harmony: { major: 'warm', mixolydian: 'heroic' }, meters: ['4/4'], bpm: [88, 112],
    form: ['iAaBa', 'iAaBaB'], chords: ['rolling', 'climbing', 'comp'], middle: ['swell', 'rolling'], bass: ['half', 'synco', 'bounce'],
    groove: ['pop', 'stroll', 'push'], kit: 'full', lead: ['pulse50', 'pulse25', 'tri'], chord: 'pluck', low: 'tri', extra: 'bell',
    counter: ['thirds', 'guide', 'sparkle'], space: 0.35,
  },
};
