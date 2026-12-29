import test from 'node:test';
import assert from 'node:assert/strict';

import { startOfLocalDay, startOfLocalDayDaysAgo } from '../src/stats.mjs';

test('начало суток считается по московскому времени, а не по UTC', () => {
  const lateEveningUtc = new Date('2026-06-15T22:30:00.000Z');
  assert.equal(
    startOfLocalDay(lateEveningUtc, 'Europe/Moscow').toISOString(),
    '2026-06-15T21:00:00.000Z',
  );
  assert.equal(
    startOfLocalDayDaysAgo(lateEveningUtc, 6, 'Europe/Moscow').toISOString(),
    '2026-06-09T21:00:00.000Z',
  );
});

test('граница месяца в часовом поясе не зависит от длины месяца', () => {
  const marchFirst = new Date('2026-03-01T09:00:00.000Z');
  assert.equal(
    startOfLocalDayDaysAgo(marchFirst, 29, 'Europe/Moscow').toISOString(),
    '2026-01-30T21:00:00.000Z',
  );
});
