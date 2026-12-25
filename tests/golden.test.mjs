// Published names keep their sound. Locally this checks every ninth sound in a few
// seconds; in CI (or with FULL=1) it checks all of them.
import test from 'node:test';
import assert from 'node:assert/strict';

import { CATEGORIES } from '../src/index.js';
import { digest, readGolden } from './golden.mjs';

const golden = await readGolden();
const all = Boolean(process.env.CI || process.env.FULL);

test(`no sound has changed (${all ? 'every one' : 'every ninth'})`, () => {
  assert.deepEqual(Object.keys(golden).sort(), [...CATEGORIES].sort(), 'golden.json must cover every category');
  const changed = CATEGORIES.filter((c) => {
    const now = digest(c, { all });
    return now.quick !== golden[c].quick || (all && now.all !== golden[c].all);
  });
  assert.deepEqual(changed, [], 'these categories no longer sound the way they were published');
});
