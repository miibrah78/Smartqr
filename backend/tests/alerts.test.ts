import test from 'node:test';
import assert from 'node:assert/strict';
import { ALERT_AHEAD, alertMessage, pickAlertTargets } from '../src/utils/alerts.ts';
import type { AlertCandidate } from '../src/utils/alerts.ts';

const w = (id: string, tokenNumber: number, extra: Partial<AlertCandidate> = {}): AlertCandidate => ({
  id,
  tokenNumber,
  status: 'waiting',
  ...extra,
});

test('alerts the next patients in line (position 0..ALERT_AHEAD), not the ones further back', () => {
  const list = [w('a', 21), w('b', 22), w('c', 23), w('d', 24), w('e', 25)];
  const t = pickAlertTargets(list);
  assert.equal(ALERT_AHEAD, 2);
  assert.deepEqual(
    t.map((x) => [x.id, x.kind, x.ahead]),
    [
      ['a', 'almost', 0],
      ['b', 'almost', 1],
      ['c', 'almost', 2],
    ]
  );
});

test('order is by token number, not by list order', () => {
  const t = pickAlertTargets([w('late', 9), w('first', 3), w('mid', 5)], 0);
  assert.deepEqual(t.map((x) => x.id), ['first']);
});

test('a patient already alerted is not alerted again', () => {
  const t = pickAlertTargets([w('a', 1, { notifiedAlmost: true }), w('b', 2)]);
  assert.deepEqual(t.map((x) => x.id), ['b']);
});

test('the patient being served gets a single "turn" alert', () => {
  const list: AlertCandidate[] = [
    { id: 'in', tokenNumber: 10, status: 'serving' },
    w('next', 11),
  ];
  const t = pickAlertTargets(list);
  assert.deepEqual(
    t.map((x) => [x.id, x.kind]),
    [
      ['next', 'almost'],
      ['in', 'turn'],
    ]
  );
  const again = pickAlertTargets([{ id: 'in', tokenNumber: 10, status: 'serving', notifiedTurn: true }]);
  assert.deepEqual(again, []);
});

test('someone who already got the turn alert is never sent "almost" later (e.g. skipped then recalled)', () => {
  assert.deepEqual(pickAlertTargets([w('a', 1, { notifiedTurn: true })]), []);
});

test('empty queue -> nobody to alert', () => {
  assert.deepEqual(pickAlertTargets([]), []);
});

test('alert texts', () => {
  assert.equal(alertMessage('turn', 42, 0, 'Sharma Clinic').title, "It's your turn! Token 42");
  assert.match(alertMessage('almost', 42, 0, 'Sharma Clinic').title, /You are next/);
  assert.match(alertMessage('almost', 42, 2, 'Sharma Clinic').body, /2 patients ahead/);
  assert.match(alertMessage('almost', 42, 1, 'Sharma Clinic').body, /1 patient ahead/);
});
