import assert from 'node:assert/strict';
import test from 'node:test';
import { exerciseById } from '../src/data/exercises.ts';
import { restReason, restRole, restRuleText, restSecondsFor, sessionRests } from '../src/lib/sessionTime.ts';
import { leadCompoundId } from '../src/lib/progression.ts';

const ids = ['barbell-bench-press', 'overhead-press', 'triceps-pushdown'];
const find = (id: string) => exerciseById(id)!;

test('the reason line is built from the rest functions, never typed', () => {
  const exercises = ids.map(find);
  assert.ok(exercises.every(Boolean));
  const lead = leadCompoundId(ids);
  const rests = sessionRests(ids);
  ids.forEach((id, i) => {
    const line = restReason({ exercise: find(id), name: find(id).name, lead: id === lead, seconds: rests[i] });
    assert.ok(line.startsWith(`${Math.floor(rests[i] / 60)}:${String(rests[i] % 60).padStart(2, '0')} · `), line);
  });
  assert.match(restReason({ exercise: find(lead!), name: 'Bench Press', lead: true, seconds: 150 }), /^2:30 · Bench Press leads today$/);
});

test('strength goal and short sessions say so, and the numbers follow the tables', () => {
  const bench = find('barbell-bench-press');
  const strength = restSecondsFor(bench, true, 'Get Stronger');
  assert.equal(strength, 180);
  assert.match(restReason({ exercise: bench, name: 'Bench Press', lead: true, goal: 'Get Stronger', seconds: strength }), /^3:00 · .*strength goal$/);
  const short = restSecondsFor(bench, true, undefined, 30);
  assert.equal(short, 120);
  assert.match(restReason({ exercise: bench, name: 'Bench Press', lead: true, sessionMinutes: 30, seconds: short }), /^2:00 · .*short session$/);
});

test('a superset switch, a pair rest and a today-only change each read as what they are', () => {
  const bench = find('barbell-bench-press');
  assert.equal(restReason({ exercise: bench, name: 'Bench', lead: true, seconds: 30, switchTo: 'Pushdown' }), '0:30 · switch to Pushdown');
  assert.match(restReason({ exercise: bench, name: 'Bench', lead: true, seconds: 180 }), /longer of the pair/);
  assert.equal(restReason({ exercise: bench, name: 'Bench', lead: true, seconds: 180, shift: 30 }), '3:00 · planned 2:30, +30 s');
  assert.equal(restReason({ exercise: bench, name: 'Bench', lead: true, seconds: 120, shift: -30 }), '2:00 · planned 2:30, −30 s');
});

test('restRole matches the seconds table', () => {
  assert.equal(restRole(find('barbell-bench-press'), true), 'lead');
  assert.equal(restRole(find('overhead-press'), false), 'compound');
});

test('the Change rest sheet rule reads its numbers from the same tables', () => {
  const text = restRuleText({ name: 'Back Squat', role: 'lead', sessionMinutes: 60 });
  assert.match(text, /2:30 for Back Squat leads today/);
  assert.match(text, /big lifts rest 2:00, small lifts 1:15, core 1:00/);
  assert.match(restRuleText({ name: 'Back Squat', role: 'lead', sessionMinutes: 30 }), /2:00 for Back Squat leads today/);
  assert.match(restRuleText({ name: 'Back Squat', role: 'strengthLead', goal: 'Get Stronger' }), /lead lift rests 3:00/);
});
