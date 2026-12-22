'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const growth = require('../www/js/growth-intelligence.js').PraxiGrowthIntelligence;

function makeStore(overrides) {
  const data = Object.assign({
    goals: { today: { date: '2026-12-22', goals: [] }, history: [] },
    rhapsody: { history: [] },
    moments: []
  }, overrides || {});
  return {
    getGoals: () => data.goals,
    getRhapsodyStatus: () => data.rhapsody,
    getMoments: () => data.moments
  };
}

test('weekly range is the completed Monday-to-Sunday week', () => {
  const range = growth.previousWeekRange(new Date(2026, 11, 22, 12));
  assert.equal(range.start, '2026-12-14');
  assert.equal(range.end, '2026-12-20');
});

test('weekly assessment combines existing goal, Rhapsody and confession records by day', () => {
  const store = makeStore({
    goals: {
      today: { date: '2026-12-22', goals: [] },
      history: [
        { date: '2026-12-14', goals: [{ id: 'g1', completed: true }] },
        { date: '2026-12-15', goals: [{ id: 'g2', completed: false }] }
      ]
    },
    rhapsody: { history: [{ date: '2026-12-14', topic: 'Faith' }] },
    moments: [{
      id: 'm1',
      timestamp: '2026-12-16T10:00:00.000Z',
      type: 'confession.declared',
      data: { confessionId: 'morning-001' }
    }]
  });

  const report = growth.buildWeeklyAssessment(store, new Date(2026, 11, 22, 12));
  assert.equal(report.period.start, '2026-12-14');
  assert.equal(report.period.end, '2026-12-20');
  assert.equal(report.summary.goalProgressDays, 1);
  assert.equal(report.summary.rhapsodyDays, 1);
  assert.equal(report.summary.recordedActiveDays, 2);
  assert.equal(report.summary.eventCounts.confessionsDeclared, 1);
  assert.equal(report.baseline, 'recorded-history-available');
});

test('comparison is withheld when the previous week has no recorded activity', () => {
  const store = makeStore({
    goals: {
      today: { date: '2026-12-22', goals: [] },
      history: [{ date: '2026-12-14', goals: [{ completed: true }] }]
    }
  });
  const report = growth.buildWeeklyAssessment(store, new Date(2026, 11, 22, 12));
  assert.equal(report.comparison.available, false);
  assert.equal(report.comparison.reason, 'insufficient-recorded-history');
});

test('missing or malformed stores return a safe empty assessment', () => {
  const report = growth.buildWeeklyAssessment({
    getGoals: () => null,
    getRhapsodyStatus: () => ({ history: 'invalid' }),
    getMoments: () => null
  }, new Date(2026, 11, 22, 12));
  assert.equal(report.summary.recordedActiveDays, 0);
  assert.equal(report.baseline, 'building-from-existing-records');
});
