import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateWait, rollingAverage, formatWait } from '../src/utils/estimate.ts';
import { normalizeMobile, isValidMobile, escapeRegex } from '../src/utils/mobile.ts';
import { addDaysYmd, daysBetweenInclusive, isValidYmd, resolveRange, ymdInTz, fmtDuration } from '../src/utils/time.ts';

test('rolling average of recent consultations (spec example 4,6,5,7,5)', () => {
  assert.equal(rollingAverage([4, 6, 5, 7, 5]), 5.4);
});

test('rolling average ignores unrealistic durations and falls back to default', () => {
  assert.equal(rollingAverage([]), 5);
  assert.equal(rollingAverage([0.1, 120, NaN]), 5);
  assert.equal(rollingAverage([4, 120, 6]), 5);
});

test('waiting time uses patients ahead x average, plus remaining time of current consultation', () => {
  const now = new Date('2026-12-07T10:00:00Z');
  // 4 ahead, avg 5, doctor started 2 min ago -> remaining 3 + 20 = 23
  const e = estimateWait({ patientsAhead: 4, avgMinutes: 5, servingStartedAt: new Date(now.getTime() - 2 * 60000), now });
  assert.equal(e.minutes, 23);
  assert.equal(e.label, 'Approximately 23 minutes');
  assert.equal(e.paused, false);
});

test('current consultation overrunning still counts at least 1 minute', () => {
  const now = new Date('2026-12-07T10:00:00Z');
  const e = estimateWait({ patientsAhead: 0, avgMinutes: 5, servingStartedAt: new Date(now.getTime() - 30 * 60000), now });
  assert.equal(e.minutes, 1);
});

test('nobody ahead and nobody inside -> any moment now; paused is flagged', () => {
  assert.equal(estimateWait({ patientsAhead: 0, avgMinutes: 5 }).label, 'Any moment now');
  const p = estimateWait({ patientsAhead: 2, avgMinutes: 5, isPaused: true });
  assert.equal(p.paused, true);
  assert.match(p.label, /after the doctor resumes/);
});

test('formatWait handles hours', () => {
  assert.equal(formatWait(60), 'Approximately 1 hr');
  assert.equal(formatWait(95), 'Approximately 1 hr 35 min');
  assert.equal(formatWait(1), 'Approximately 1 minute');
});

test('mobile normalisation', () => {
  assert.equal(normalizeMobile('+91 98765-43210'), '9876543210');
  assert.equal(normalizeMobile('09876543210'), '9876543210');
  assert.equal(normalizeMobile('9876543210'), '9876543210');
  assert.equal(isValidMobile('9876543210'), true);
  assert.equal(isValidMobile('12345'), false);
  assert.equal(escapeRegex('a.b*c'), 'a\\.b\\*c');
});

test('clinic-local date uses the clinic timezone, not UTC', () => {
  // 2026-12-06 20:00 UTC is already 07 Dec 01:30 in India
  assert.equal(ymdInTz(new Date('2026-12-06T20:00:00Z'), 'Asia/Kolkata'), '2026-12-07');
  assert.equal(ymdInTz(new Date('2026-12-06T20:00:00Z'), 'UTC'), '2026-12-06');
});

test('date helpers', () => {
  assert.equal(addDaysYmd('2026-12-31', 1), '2027-01-01');
  assert.equal(addDaysYmd('2026-03-01', -1), '2026-02-28');
  assert.deepEqual(daysBetweenInclusive('2026-12-05', '2026-12-07'), ['2026-12-05', '2026-12-06', '2026-12-07']);
  assert.equal(isValidYmd('2026-02-30'), false);
  assert.equal(isValidYmd('2026-12-07'), true);
});

test('report ranges', () => {
  const today = '2026-12-07';
  assert.deepEqual(resolveRange('today', today), { from: today, to: today });
  assert.deepEqual(resolveRange('yesterday', today), { from: '2026-12-06', to: '2026-12-06' });
  assert.deepEqual(resolveRange('last7', today), { from: '2026-12-01', to: today });
  assert.deepEqual(resolveRange('last30', today), { from: '2026-11-08', to: today });
  assert.deepEqual(resolveRange('month', today), { from: '2026-12-01', to: today });
  assert.deepEqual(resolveRange('custom', today, '2026-12-01', '2026-12-03'), { from: '2026-12-01', to: '2026-12-03' });
  assert.equal(resolveRange('custom', today, '2026-12-05', '2026-12-01'), null); // from > to
  assert.equal(resolveRange('custom', today, '2020-01-01', '2026-12-01'), null); // > 366 days
  assert.equal(resolveRange('custom', today, 'nope', '2026-12-01'), null);
  assert.equal(resolveRange('bogus', today), null);
});

test('duration formatting', () => {
  assert.equal(fmtDuration(320000), '5m 20s');
});
