// The part of a song that belongs to its number. `town_042`, `battle_042` and
// `boss_042` are the same tune in different clothes, because the tune comes from
// "042" and only the clothes come from the style.
//
// A theme is pitch shapes (scale steps, so they survive a change of mode) and
// rhythms (written in all three metres, so they survive a waltz). It has an opening
// idea, a way of arguing it, an ending, and a second idea for the middle.

import { Rng } from '../dsp.js';

// One bar of rhythm each, in eighth notes. The same number of notes in every metre,
// which is what lets one tune be a march, a waltz and a jig.
export const CELLS = [
  { n: 2, '4/4': [4, 4], '3/4': [4, 2], '6/8': [3, 3] },
  { n: 2, '4/4': [6, 2], '3/4': [4, 2], '6/8': [5, 1] },
  { n: 3, '4/4': [4, 2, 2], '3/4': [2, 2, 2], '6/8': [3, 2, 1] },
  { n: 3, '4/4': [3, 3, 2], '3/4': [3, 1, 2], '6/8': [2, 1, 3] },
  { n: 3, '4/4': [2, 4, 2], '3/4': [2, 3, 1], '6/8': [2, 1, 3] },
  { n: 3, '4/4': [3, 1, 4], '3/4': [3, 1, 2], '6/8': [2, 1, 3] },
  { n: 3, '4/4': [6, 1, 1], '3/4': [4, 1, 1], '6/8': [4, 1, 1] },
  { n: 4, '4/4': [2, 2, 2, 2], '3/4': [2, 1, 1, 2], '6/8': [2, 1, 2, 1] },
  { n: 4, '4/4': [3, 1, 2, 2], '3/4': [3, 1, 1, 1], '6/8': [3, 1, 1, 1] },
  { n: 4, '4/4': [2, 1, 1, 4], '3/4': [2, 1, 1, 2], '6/8': [1, 1, 1, 3] },
  { n: 4, '4/4': [1, 1, 2, 4], '3/4': [1, 1, 2, 2], '6/8': [1, 1, 1, 3] },
  { n: 4, '4/4': [3, 1, 3, 1], '3/4': [2, 1, 2, 1], '6/8': [2, 1, 2, 1] },
  { n: 5, '4/4': [2, 1, 1, 2, 2], '3/4': [2, 1, 1, 1, 1], '6/8': [2, 1, 1, 1, 1] },
  { n: 5, '4/4': [1, 1, 1, 1, 4], '3/4': [1, 1, 1, 1, 2], '6/8': [1, 1, 1, 1, 2] },
  { n: 5, '4/4': [1, 2, 1, 2, 2], '3/4': [1, 1, 1, 1, 2], '6/8': [2, 1, 1, 1, 1] },
  { n: 5, '4/4': [3, 1, 1, 1, 2], '3/4': [2, 1, 1, 1, 1], '6/8': [2, 1, 1, 1, 1] },
];

/** How a phrase breathes out: one long note, sometimes with a pickup out of it. */
export const LANDINGS = [
  { n: 1, '4/4': [6, -2], '3/4': [4, -2], '6/8': [5, -1] },
  { n: 1, '4/4': [8], '3/4': [6], '6/8': [6] },
  { n: 2, '4/4': [2, 5, -1], '3/4': [1, 4, -1], '6/8': [1, 4, -1] },
  { n: 3, '4/4': [1, 1, 5, -1], '3/4': [1, 1, 3, -1], '6/8': [1, 1, 3, -1] },
];

const VOICES = 3; // each style has three lead sounds; the theme always picks the same slot

/**
 * A melodic shape of `n` scale steps. Mostly steps, some thirds, the odd leap, and
 * a leap is answered by moving back the other way — which is most of what makes a
 * line singable.
 */
function shape(rng, n, from, { low = -3, high = 9, lean = 0 } = {}) {
  const out = [from];
  let last = 0;
  while (out.length < n) {
    const at = out.at(-1);
    let move;
    if (Math.abs(last) >= 3) move = -Math.sign(last) * rng.choice([1, 1, 1, 2]);
    else {
      const size = rng.choice([0, 1, 1, 1, 1, 1, 2, 2, 2, 3, 4]);
      const up = rng.random() < 0.5 + lean - (at - 3) * 0.05; // gravity towards the middle
      move = up ? size : -size;
    }
    if (move === 0 && last === 0 && out.length > 1) move = rng.choice([1, -1]);
    const next = Math.max(low, Math.min(high, at + move));
    last = next - at;
    out.push(next);
  }
  return out;
}

/** Everything about a song that its suffix decides. */
export function makeTheme(suffix) {
  const rng = new Rng(`theme_${suffix}`);
  const tonic = rng.randint(0, 11);
  const voice = rng.randint(0, VOICES - 1);

  // The opening idea: two bars, the first busier than the second as often as not.
  const cells = [rng.randint(2, CELLS.length - 1), rng.randint(0, CELLS.length - 1)];
  if (CELLS[cells[0]].n + CELLS[cells[1]].n < 5) cells[0] = rng.randint(7, CELLS.length - 1);
  const start = rng.choice([0, 0, 2, 2, 4, 4, 7]);
  const opening = shape(rng, CELLS[cells[0]].n + CELLS[cells[1]].n, start, { lean: start >= 4 ? -0.12 : 0.12 });

  // Its two endings: one that asks (settling away from home) and one that answers.
  const landings = [rng.randint(0, LANDINGS.length - 1), rng.randint(0, LANDINGS.length - 1)];
  const approach = rng.choice([1, 1, -1]); // down into the last note, or up

  // The middle: a new rhythm, starting higher, moved by step rather than repeated.
  const middleCells = [rng.randint(2, CELLS.length - 1), rng.randint(0, CELLS.length - 1)];
  const lift = rng.choice([4, 5, 5, 7]);
  const middle = shape(rng, CELLS[middleCells[0]].n + CELLS[middleCells[1]].n, lift, { low: 0, high: 11, lean: -0.05 });
  const sequence = rng.choice([1, -1, -1, 2]);

  // How the tune is argued. A period states the idea twice and ends it two ways; a
  // sentence states it, moves it, then breaks off its first bar and drives to the end.
  const plan = rng.choice(['period', 'period', 'sentence']);
  const drive = rng.choice([1, 1, -1]);

  return {
    suffix, tonic, voice, cells, opening, landings, approach, middleCells, middle, sequence, plan, drive,
    answer: rng.choice([1, 2, -1, 0]),
  };
}
