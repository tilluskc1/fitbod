import assert from 'node:assert/strict';
import test from 'node:test';
import { restEnded, shouldCue } from '../src/lib/restCue.ts';

const tick = (prev: number, remaining: number, extra = {}) =>
  ({ prev, remaining, active: true, paused: false, muted: false, ...extra });

test('fires exactly once, when the countdown reaches zero', () => {
  const seq = [3, 2, 1, 0, 0, 0];
  const fired = seq.slice(1).filter((remaining, i) => shouldCue(tick(seq[i], remaining)));
  assert.equal(fired.length, 1);
});

test('does not fire while time remains or when idle', () => {
  assert.equal(shouldCue(tick(5, 4)), false);
  assert.equal(shouldCue(tick(0, 0)), false);
});

test('never fires while paused', () => {
  assert.equal(shouldCue(tick(1, 0, { paused: true })), false);
});

test('never fires when the rest was skipped or the session finished (inactive)', () => {
  assert.equal(shouldCue(tick(1, 0, { active: false })), false);
});

test('muted silences the cue but the rest still ends', () => {
  assert.equal(shouldCue(tick(1, 0, { muted: true })), false);
  assert.equal(restEnded(tick(1, 0, { muted: true })), true);
});

test('+30 s before zero postpones the cue to the new zero', () => {
  // 2 -> 1, extend by 30 -> 31, then counts down to zero.
  assert.equal(shouldCue(tick(2, 1)), false);
  assert.equal(shouldCue(tick(1, 31)), false);
  assert.equal(shouldCue(tick(1, 0)), true);
});

import { createSession, logSet, restRemaining, skipExercise } from '../src/lib/session.ts';
import { isRestMuted, setRestMuted } from '../src/lib/restCue.ts';

test('skipping the exercise through the real skip path ends the rest, so no cue', () => {
  const set = (done: boolean) => ({ weight: 0, reps: 8, done, completedAt: null });
  const base = createSession({
    id: 's1', name: 'Push', dayIndex: 0, now: '2026-01-01T10:00:00.000Z',
    exercises: [{ exerciseId: 'push-up', name: 'Push-Up', planned: [{ weight: 0, reps: 8 }, { weight: 0, reps: 8 }], performed: [set(false), set(false)] }],
  });
  const rested = logSet(base, 0, 0, '2026-01-01T10:01:00.000Z');
  const before = restRemaining(rested, Date.parse('2026-01-01T10:01:30.000Z'));
  const skipped = skipExercise(rested, 0);
  const after = restRemaining(skipped, Date.parse('2026-01-01T10:01:30.000Z'));
  assert.ok(before > 0);
  assert.equal(skipped.restStartedAt, null);
  assert.equal(shouldCue({ prev: before, remaining: after, active: Boolean(skipped.restStartedAt), paused: false, muted: false }), false);
});

test('mute belongs to the open workout and resets for a new session id', () => {
  setRestMuted('a', true);
  assert.equal(isRestMuted('a'), true);
  assert.equal(isRestMuted('b'), false);
});

import { CUE_GAIN, CUE_TONES, REST_CUE_KEY, readRestCueMode, writeRestCueMode } from '../src/lib/restCue.ts';

test('(#510) rest cue mode is device-local, defaults to sound, and ignores junk', () => {
  const map = new Map<string, string>();
  const kv = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => { map.set(k, v); } };
  assert.equal(readRestCueMode(kv), 'sound');
  writeRestCueMode('off', kv);
  assert.equal(map.get(REST_CUE_KEY), 'off');
  assert.equal(readRestCueMode(kv), 'off');
  writeRestCueMode('vibrate', kv);
  assert.equal(readRestCueMode(kv), 'vibrate');
  map.set(REST_CUE_KEY, 'loud');
  assert.equal(readRestCueMode(kv), 'sound');
  assert.equal(readRestCueMode(null), 'sound');
  const throwing = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
  assert.equal(readRestCueMode(throwing), 'sound');
  assert.doesNotThrow(() => writeRestCueMode('off', throwing));
});

test('(#510) the chime is two rising notes, three times louder than before', () => {
  assert.deepEqual([...CUE_TONES], [880, 1175]);
  assert.ok(CUE_GAIN >= 0.6);
});

// (#510 review) The real nodes and the audio session, on a fake AudioContext and navigator.
test('D4: the cue uses a transient audio session and plays 880 then 1175 Hz at 0.6, repeated once', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const oscillators: { frequency: number; type: string }[] = [];
  const peaks: number[] = [];
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime(v: number) { peaks.push(v); } });
  const node = () => ({ connect: (next: unknown) => next ?? node() });
  class FakeAudioContext {
    currentTime = 0;
    destination = {};
    resume() { return Promise.resolve(); }
    createGain() { return { ...node(), gain: param() }; }
    createOscillator() {
      const osc = { ...node(), type: '', frequency: { value: 0 }, start() {}, stop() {} };
      queueMicrotask(() => oscillators.push({ frequency: osc.frequency.value, type: osc.type }));
      return osc;
    }
  }
  const session = { type: 'auto' };
  const g = globalThis as Record<string, unknown>;
  const savedCtx = g.AudioContext;
  g.AudioContext = FakeAudioContext;
  Object.defineProperty(globalThis.navigator, 'audioSession', { value: session, configurable: true });
  t.after(() => {
    g.AudioContext = savedCtx;
    delete (globalThis.navigator as unknown as Record<string, unknown>).audioSession;
  });
  const { primeRestAudio, playRestCue, cancelRestCue, previewRestCue } = await import('../src/lib/restCue.ts');

  primeRestAudio();
  assert.equal(session.type, 'transient');
  playRestCue('sound');
  await Promise.resolve();
  assert.deepEqual(oscillators.map((o) => o.frequency), [880, 1175]);
  assert.ok(peaks.includes(0.6));
  t.mock.timers.tick(1000);
  await Promise.resolve();
  assert.equal(oscillators.length, 4, 'repeats once after 1 s');
  t.mock.timers.tick(5000);
  await Promise.resolve();
  assert.equal(oscillators.length, 4, 'and only once');

  playRestCue('sound');
  cancelRestCue();
  t.mock.timers.tick(1000);
  await Promise.resolve();
  assert.equal(oscillators.length, 6, 'a tap before 1 s stops the repeat');

  playRestCue('off');
  t.mock.timers.tick(1000);
  await Promise.resolve();
  assert.equal(oscillators.length, 6, 'off plays nothing');

  previewRestCue();
  t.mock.timers.tick(2000);
  await Promise.resolve();
  assert.equal(oscillators.length, 8, "settings' test chime plays once, no repeat");
});
