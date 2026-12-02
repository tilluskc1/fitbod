import assert from 'node:assert/strict';
import test from 'node:test';
import { EXERCISES } from '../src/data/exercises.ts';
import { seededOrder } from '../src/lib/generator.ts';

// #479: the seeded tie order gives each exercise its own key (a hash of the seed and its id), so
// whether A comes before B never depends on which other exercises are in the pool. The old
// Fisher-Yates shuffle swapped by position, so adding or dropping one unrelated exercise (a new
// catalog entry, an exclusion, a held-out promoted entry) could flip two others.

const before = (order: { id: string }[], a: string, b: string) =>
  order.findIndex((item) => item.id === a) < order.findIndex((item) => item.id === b);

test('removing or adding an unrelated exercise leaves the relative order of two others unchanged', () => {
  const pool = EXERCISES.map((exercise) => ({ id: exercise.id }));
  let pairs = 0;
  for (const seed of [7, 20, 33, 46, 59, 72]) {
    const full = seededOrder(pool, seed);
    for (let step = 0; step < 40; step += 1) {
      const [a, b, other] = [pool[(step * 7) % pool.length], pool[(step * 13 + 5) % pool.length], pool[(step * 29 + 11) % pool.length]];
      if (a.id === b.id || other.id === a.id || other.id === b.id) continue;
      const without = seededOrder(pool.filter((item) => item.id !== other.id), seed);
      const added = seededOrder([...pool, { id: `unrelated-${step}` }], seed);
      assert.equal(before(without, a.id, b.id), before(full, a.id, b.id), `seed ${seed}: dropping ${other.id} flips ${a.id}/${b.id}`);
      assert.equal(before(added, a.id, b.id), before(full, a.id, b.id), `seed ${seed}: adding an exercise flips ${a.id}/${b.id}`);
      pairs += 1;
    }
  }
  assert.ok(pairs > 200, `${pairs} pairs checked`);
});

test('the order depends on the seed, is a permutation, and is the same for the same pool in any input order', () => {
  const pool = EXERCISES.map((exercise) => ({ id: exercise.id }));
  const ids = (order: { id: string }[]) => order.map((item) => item.id);
  const seven = ids(seededOrder(pool, 7));
  assert.deepEqual([...seven].sort(), ids(pool).sort());
  assert.notDeepEqual(seven, ids(seededOrder(pool, 20)), 'another day index reorders the pool');
  assert.deepEqual(ids(seededOrder([...pool].reverse(), 7)), seven, 'the input order does not matter');
});
