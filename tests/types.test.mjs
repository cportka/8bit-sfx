// The .d.ts is written by hand, so check it still describes the module it sits next to.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import * as lib from '../src/index.js';
import * as music from '../src/music/index.js';

const dts = await readFile(new URL('../src/index.d.ts', import.meta.url), 'utf8');
const musicDts = await readFile(new URL('../src/music/index.d.ts', import.meta.url), 'utf8');

test('every export is typed, and nothing typed is missing', () => {
  for (const [text, module] of [[dts, lib], [musicDts, music]]) {
    const typed = [...text.matchAll(/^export (?:const|function|class) (\w+)/gm)].map((m) => m[1]);
    assert.deepEqual([...new Set(typed)].sort(), Object.keys(module).sort());
  }
});

/** The member names an interface or class body declares. */
const members = (text, header) => [...text.slice(text.indexOf(header)).match(/\{([\s\S]+?)\n\}/)[1]
  .matchAll(/^ {2}(?:readonly )?(\w+)\??[:(]/gm)].map((m) => m[1]);

test('songs carry what their types promise', () => {
  assert.deepEqual([...musicDts.match(/export type Style =([^;]+);/)[1].matchAll(/'(\w+)'/g)].map((m) => m[1]), [...music.STYLES]);
  assert.deepEqual(members(musicDts, 'export interface Score {').sort(), Object.keys(music.score('town_042')).sort());
  assert.deepEqual(members(musicDts, 'export interface SongInfo {').sort(), Object.keys(music.songInfo('town_042')).sort());
  const player = new music.MusicPlayer();
  for (const m of members(musicDts, 'export class MusicPlayer {')) if (m !== 'constructor') assert.ok(m in player, `MusicPlayer.${m}`);
  const used = new Set(music.STYLES.flatMap((s) => music.score(`${s}_3`).parts.beat.map((h) => h.drum)));
  const drums = musicDts.match(/drum: ([^;]+);/)[1];
  for (const d of used) assert.ok(drums.includes(`'${d}'`), `untyped drum ${d}`);
});

test('the Category type lists the real categories', () => {
  const union = dts.match(/export type Category =([^;]+);/)[1];
  assert.deepEqual([...union.matchAll(/'(\w+)'/g)].map((m) => m[1]).sort(), [...lib.CATEGORIES].sort());
});

test('SfxPlayer and catalog entries carry the members the types promise', () => {
  const player = dts.match(/export class SfxPlayer \{([\s\S]+?)\n\}/)[1];
  for (const [, method] of player.matchAll(/^ {2}(\w+)\(/gm)) {
    if (method !== 'constructor') assert.equal(typeof lib.SfxPlayer.prototype[method], 'function', method);
  }
  const entry = dts.match(/export interface CatalogEntry \{([\s\S]+?)\n\}/)[1];
  const promised = new Set([...entry.matchAll(/^ {2}(\w+)\??:/gm)].map((m) => m[1]));
  const required = [...entry.matchAll(/^ {2}(\w+):/gm)].map((m) => m[1]);
  for (const name of ['kick_003', 'aura_005', 'rpg_door']) {
    const real = Object.keys(lib.describeFull(name)).filter((k) => k !== 'name');
    for (const k of real) assert.ok(promised.has(k), `${name} has an untyped field: ${k}`);
    for (const k of required) assert.ok(real.includes(k), `${name} is missing ${k}`);
  }
});
