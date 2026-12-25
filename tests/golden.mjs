#!/usr/bin/env node
// "Existing names keep their sound" is a promise in the README. This is what holds
// the library to it: a digest of every category's audio, kept in golden.json.
//
//   node tests/golden.mjs         # check every sound
//   node tests/golden.mjs --add   # record digests for categories that have none yet
//
// There is deliberately no option to overwrite a digest. If one has to change, a
// published sound has changed, and that is a major version.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { CATEGORIES, effectNames, renderPcm } from '../src/index.js';

const FILE = new URL('./golden.json', import.meta.url);
const QUICK = 9; // the quick digest covers every ninth sound

export const readGolden = async () => JSON.parse(await readFile(FILE, 'utf8').catch(() => '{}'));

/** Digest of one category's finished 8-bit audio: { quick, all }, or just quick. */
export function digest(category, { all = true } = {}) {
  const names = effectNames().filter((n) => n.slice(0, n.lastIndexOf('_')) === category);
  const quick = createHash('sha256');
  const every = createHash('sha256');
  names.forEach((name, i) => {
    if (!all && i % QUICK) return;
    const pcm = renderPcm(name);
    if (i % QUICK === 0) quick.update(name).update(pcm);
    every.update(name).update(pcm);
  });
  const hex = (h) => h.digest('hex').slice(0, 16);
  return all ? { quick: hex(quick), all: hex(every) } : { quick: hex(quick) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const golden = await readGolden();
  const add = process.argv.includes('--add');
  let changed = 0;
  for (const c of CATEGORIES) {
    if (add && golden[c]) continue;
    const now = digest(c);
    if (add) {
      golden[c] = now;
      console.log(`recorded ${c}`);
    } else if (!golden[c] || golden[c].all !== now.all) {
      changed++;
      console.log(`${golden[c] ? 'CHANGED' : 'NOT RECORDED'}  ${c}`);
    }
  }
  if (add) await writeFile(FILE, JSON.stringify(golden, null, 1) + '\n');
  else console.log(changed ? `${changed} categories differ from golden.json` : `all ${CATEGORIES.length} categories unchanged`);
  process.exit(changed ? 1 : 0);
}
