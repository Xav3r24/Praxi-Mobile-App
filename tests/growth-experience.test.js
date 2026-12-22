'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const experience = require('../www/js/growth-experience.js').PraxiGrowthExperience;

test('Praxiom reflection acknowledges a return without guilt or pressure', () => {
  const result = experience.reflectionFor({ summary: {} }, {
    baseline: 'recorded-history-available',
    observations: [{ type: 'return-after-gap', gapDays: 12, message: 'Returned after a 12-day gap.' }]
  });
  assert.equal(result.headline, 'Your return matters.');
  assert.match(result.message, /12-day gap/);
  assert.match(result.message, /do not need to make up/);
});

test('Praxiom does not infer inactivity when the available records are empty', () => {
  const result = experience.reflectionFor({ summary: { hasRecordedActivity: false } }, {
    baseline: 'building-from-existing-records',
    observations: [{ type: 'insufficient-history', message: 'No pattern yet.' }]
  });
  assert.equal(result.artwork, 'companion.resting');
  assert.match(result.message, /only going to draw conclusions from activity Praxi has actually recorded/);
});

test('Praxiom can describe a week using only recorded active days', () => {
  const result = experience.reflectionFor({ summary: { hasRecordedActivity: true, recordedActiveDays: 4 } }, {
    baseline: 'recorded-history-available',
    observations: []
  });
  assert.match(result.message, /4 distinct days/);
  assert.doesNotMatch(result.message, /streak/i);
});

test('date labels are rendered from local calendar dates', () => {
  assert.equal(experience.formatDate('2026-12-21'), new Date(2026, 11, 21, 12).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }));
});
