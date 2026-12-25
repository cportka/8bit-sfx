// SfxPlayer against a stand-in AudioContext that writes down what it was told.
import test from 'node:test';
import assert from 'node:assert/strict';

import { SfxPlayer, render } from '../src/index.js';

class FakeParam {
  constructor() { this.value = 1; this.events = []; }
  setValueAtTime(v, t) { this.value = v; this.events.push(['set', v, t]); }
  linearRampToValueAtTime(v, t) { this.events.push(['ramp', v, t]); }
  cancelScheduledValues(t) { this.events.push(['cancel', t]); }
}

class FakeContext {
  constructor() { this.currentTime = 10; this.state = 'running'; this.destination = {}; this.sources = []; this.gains = []; }
  createBuffer(channels, length, rate) {
    const data = new Float32Array(length);
    return { length, duration: length / rate, sampleRate: rate, getChannelData: () => data };
  }
  createBufferSource() {
    const s = { playbackRate: { value: 1 }, loop: false, connect() {}, start(t) { s.started = t; }, stop(t) { s.stopped = t; } };
    this.sources.push(s);
    return s;
  }
  createGain() {
    const g = { gain: new FakeParam(), connect() {} };
    this.gains.push(g);
    return g;
  }
}

const player = (opts) => {
  const context = new FakeContext();
  return { context, sfx: new SfxPlayer({ context, ...opts }) };
};

test('a one-shot plays once, untouched', () => {
  const { context, sfx } = player({ volume: 0.5 });
  const node = sfx.play('kick_003', { volume: 0.5, rate: 2 });
  assert.equal(node.loop, false);
  assert.equal(node.started, 0);
  assert.equal(node.playbackRate.value, 2);
  assert.equal(context.gains[0].gain.value, 0.25);
  assert.deepEqual(context.gains[0].gain.events, [], 'sounds with their own fades get no extra ones');
  assert.deepEqual([...node.buffer.getChannelData(0)], [...render('kick_003')]);
});

test('loop: true repeats until stop(), which fades instead of clicking', () => {
  const { context, sfx } = player();
  const node = sfx.play('aura_005', { loop: true, volume: 0.6 });
  assert.equal(node.loop, true);
  const g = context.gains[0].gain;
  assert.deepEqual(g.events, [['set', 0, 10], ['ramp', 0.6, 10.008]], 'eases in, and nothing tells it to end');

  context.currentTime = 12;
  g.value = 0.6;
  sfx.stop(node, 0.1);
  assert.deepEqual(g.events.slice(-3), [['cancel', 12], ['set', 0.6, 12], ['ramp', 0, 12.1]]);
  assert.equal(node.stopped, 12.1);

  node.stopped = undefined;
  sfx.stop(node); // a second stop is harmless
  assert.equal(node.stopped, undefined);
  sfx.stop(null); // so is stopping what play() returned while muted
});

test('a seamless loop played once gets edges, so it neither starts nor ends on a click', () => {
  const { context, sfx } = player();
  const node = sfx.play('aura_005', { when: 1, rate: 2 });
  assert.equal(node.loop, false);
  assert.equal(node.started, 11);
  const [start, up, hold, down] = context.gains[0].gain.events;
  assert.deepEqual(start, ['set', 0, 11]);
  assert.equal(up[1], 1);
  assert.equal(hold[1], 1);
  assert.equal(down[1], 0);
  assert.ok(Math.abs(down[2] - (11 + node.buffer.duration / 2)) < 1e-9, 'fades out as the buffer runs out, at its playback rate');
});

test('buffers are synthesized once', () => {
  const { sfx } = player();
  const a = sfx.play('zap_010').buffer;
  assert.equal(sfx.play('zap_010').buffer, a);
  assert.equal(sfx.prepare('zap_010'), a);
});
