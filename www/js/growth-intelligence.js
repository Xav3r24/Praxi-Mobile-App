/* =========================================================
   PRAXI GROWTH INTELLIGENCE
   ---------------------------------------------------------
   Read-only analysis of verified, locally stored activity.
   This first foundation deliberately reuses PraxiStore's
   existing goal history, Rhapsody history and moment ledger.
   It does not invent missing history, write app state, send
   notifications, or change existing reminder behaviour.
   ========================================================= */
(function (root) {
  'use strict';

  function validDate(value) {
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
      return new Date(value.getTime());
    }
    if (typeof value !== 'string' || !value.trim()) return null;
    // Date-only records are local calendar dates, not UTC instants.
    var dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (dateOnly) {
      return new Date(
        Number(dateOnly[1]),
        Number(dateOnly[2]) - 1,
        Number(dateOnly[3]),
        12, 0, 0, 0
      );
    }
    var parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  function dateKey(date) {
    return date.getFullYear() + '-' +
      String(date.getMonth() + 1).padStart(2, '0') + '-' +
      String(date.getDate()).padStart(2, '0');
  }

  function shiftDate(date, days) {
    var shifted = new Date(date.getTime());
    shifted.setDate(shifted.getDate() + days);
    shifted.setHours(12, 0, 0, 0);
    return shifted;
  }

  function previousWeekRange(referenceDate) {
    var reference = validDate(referenceDate) || new Date();
    reference.setHours(12, 0, 0, 0);
    var daysSinceMonday = (reference.getDay() + 6) % 7;
    var thisMonday = shiftDate(reference, -daysSinceMonday);
    var start = shiftDate(thisMonday, -7);
    var end = shiftDate(start, 6);
    return {
      start: dateKey(start),
      end: dateKey(end),
      startDate: start,
      endDate: end
    };
  }

  function rangeKeys(range) {
    var keys = [];
    for (var i = 0; i < 7; i += 1) {
      keys.push(dateKey(shiftDate(range.startDate, i)));
    }
    return keys;
  }

  function safeCall(target, method, fallback) {
    try {
      return target && typeof target[method] === 'function'
        ? target[method]() : fallback;
    } catch (error) {
      return fallback;
    }
  }

  function collectSources(store) {
    var goals = safeCall(store, 'getGoals', null);
    var rhapsody = safeCall(store, 'getRhapsodyStatus', null);
    var moments = safeCall(store, 'getMoments', []);
    return {
      goals: goals && typeof goals === 'object' ? goals : null,
      rhapsody: rhapsody && typeof rhapsody === 'object' ? rhapsody : null,
      moments: Array.isArray(moments) ? moments : []
    };
  }

  function summarizeRange(sources, range) {
    var keys = rangeKeys(range);
    var keySet = new Set(keys);
    var goalsByDate = new Map();
    var goalRecords = [];
    var goalState = sources.goals;

    if (goalState) {
      goalRecords = (Array.isArray(goalState.history) ? goalState.history : []).slice();
      if (goalState.today && goalState.today.date) goalRecords.push(goalState.today);
    }

    goalRecords.forEach(function (entry) {
      if (!entry || !keySet.has(entry.date) || !Array.isArray(entry.goals)) return;
      var completed = entry.goals.filter(function (goal) {
        return goal && goal.completed === true;
      }).length;
      goalsByDate.set(entry.date, completed);
    });

    var rhapsodyDates = new Set();
    var rhapsodyHistory = sources.rhapsody &&
      Array.isArray(sources.rhapsody.history)
      ? sources.rhapsody.history : [];
    rhapsodyHistory.forEach(function (entry) {
      if (entry && entry.date && keySet.has(entry.date)) {
        rhapsodyDates.add(entry.date);
      }
    });

    var eventCounts = {
      goalsCompleted: 0,
      rhapsodyCompleted: 0,
      confessionsDeclared: 0,
      remindersCompleted: 0
    };
    var momentDates = {
      goals: new Set(),
      rhapsody: new Set(),
      confessions: new Set(),
      reminders: new Set()
    };

    sources.moments.forEach(function (moment) {
      if (!moment || !moment.timestamp) return;
      var timestamp = validDate(moment.timestamp);
      if (!timestamp) return;
      var key = dateKey(timestamp);
      if (!keySet.has(key)) return;
      var type = String(moment.type || '').toLowerCase();

      if (type === 'goal.completed') {
        eventCounts.goalsCompleted += 1;
        momentDates.goals.add(key);
      } else if (type === 'rhapsody.completed') {
        eventCounts.rhapsodyCompleted += 1;
        momentDates.rhapsody.add(key);
      } else if (type === 'confession.declared') {
        eventCounts.confessionsDeclared += 1;
        momentDates.confessions.add(key);
      } else if (type === 'reminder.completed') {
        eventCounts.remindersCompleted += 1;
        momentDates.reminders.add(key);
      }
    });

    var goalDays = keys.filter(function (key) {
      return (goalsByDate.get(key) || 0) > 0 || momentDates.goals.has(key);
    });
    var rhapsodyDays = keys.filter(function (key) {
      return rhapsodyDates.has(key) || momentDates.rhapsody.has(key);
    });
    var activeDays = new Set(goalDays.concat(rhapsodyDays));
    momentDates.confessions.forEach(function (key) { activeDays.add(key); });
    momentDates.reminders.forEach(function (key) { activeDays.add(key); });

    return {
      start: range.start,
      end: range.end,
      days: 7,
      goalProgressDays: goalDays.length,
      rhapsodyDays: rhapsodyDays.length,
      recordedActiveDays: activeDays.size,
      goalCompletionCountsByDay: keys.map(function (key) {
        return { date: key, completed: goalsByDate.get(key) || 0 };
      }),
      eventCounts: eventCounts,
      sourceAvailability: {
        dailyGoals: !!sources.goals,
        rhapsody: !!sources.rhapsody,
        momentLedger: Array.isArray(sources.moments)
      },
      hasRecordedActivity: activeDays.size > 0
    };
  }

  function compareWeeks(current, previous) {
    if (!current.hasRecordedActivity || !previous.hasRecordedActivity) {
      return { available: false, reason: 'insufficient-recorded-history' };
    }
    var difference = current.recordedActiveDays - previous.recordedActiveDays;
    return {
      available: true,
      activeDayDifference: difference,
      direction: difference > 0 ? 'increased' : difference < 0 ? 'decreased' : 'unchanged'
    };
  }

  function buildWeeklyAssessment(store, referenceDate) {
    if (!store) return null;
    var sources = collectSources(store);
    var currentRange = previousWeekRange(referenceDate);
    var previousRange = {
      startDate: shiftDate(currentRange.startDate, -7),
      endDate: shiftDate(currentRange.endDate, -7)
    };
    previousRange.start = dateKey(previousRange.startDate);
    previousRange.end = dateKey(previousRange.endDate);

    var current = summarizeRange(sources, currentRange);
    var previous = summarizeRange(sources, previousRange);
    var comparison = compareWeeks(current, previous);
    var observations = [];

    if (current.goalProgressDays > 0) {
      observations.push({
        type: 'goal-progress',
        value: current.goalProgressDays,
        message: current.goalProgressDays + ' day' +
          (current.goalProgressDays === 1 ? '' : 's') +
          ' with recorded progress on a Daily Goal.'
      });
    }
    if (current.rhapsodyDays > 0) {
      observations.push({
        type: 'rhapsody-engagement',
        value: current.rhapsodyDays,
        message: current.rhapsodyDays + ' day' +
          (current.rhapsodyDays === 1 ? '' : 's') +
          ' with a recorded Rhapsody reading.'
      });
    }
    if (comparison.available) {
      observations.push({
        type: 'weekly-change',
        value: comparison.activeDayDifference,
        direction: comparison.direction,
        message: comparison.activeDayDifference === 0
          ? 'Your recorded activity days matched the previous week.'
          : 'Your recorded activity days ' + comparison.direction +
            ' by ' + Math.abs(comparison.activeDayDifference) +
            ' compared with the previous week.'
      });
    }

    return {
      period: { start: current.start, end: current.end, label: 'Previous Monday to Sunday' },
      summary: current,
      comparison: comparison,
      observations: observations,
      baseline: current.hasRecordedActivity || previous.hasRecordedActivity
        ? 'recorded-history-available'
        : 'building-from-existing-records',
      generatedAt: new Date().toISOString()
    };
  }


  function collectActivityDays(sources) {
    var days = new Set();
    var goalState = sources.goals;
    var goalRecords = [];
    if (goalState) {
      goalRecords = (Array.isArray(goalState.history) ? goalState.history : []).slice();
      if (goalState.today && goalState.today.date) goalRecords.push(goalState.today);
    }
    goalRecords.forEach(function (entry) {
      if (!entry || !entry.date || !Array.isArray(entry.goals)) return;
      if (entry.goals.some(function (goal) { return goal && goal.completed === true; })) {
        days.add(entry.date);
      }
    });

    var rhapsodyHistory = sources.rhapsody && Array.isArray(sources.rhapsody.history)
      ? sources.rhapsody.history : [];
    rhapsodyHistory.forEach(function (entry) {
      if (entry && typeof entry.date === 'string' && entry.date) days.add(entry.date);
    });

    sources.moments.forEach(function (moment) {
      if (!moment || !moment.timestamp) return;
      var type = String(moment.type || '').toLowerCase();
      if (type !== 'goal.completed' && type !== 'rhapsody.completed' &&
          type !== 'confession.declared' && type !== 'reminder.completed') return;
      var parsed = validDate(moment.timestamp);
      if (parsed) days.add(dateKey(parsed));
    });
    return Array.from(days).filter(function (key) {
      return !!validDate(key);
    }).sort();
  }

  function dayDifference(olderKey, newerKey) {
    var older = validDate(olderKey);
    var newer = validDate(newerKey);
    if (!older || !newer) return null;
    return Math.round((newer.getTime() - older.getTime()) / 86400000);
  }

  function buildGrowthSignals(store, referenceDate) {
    if (!store) return null;
    var sources = collectSources(store);
    var reference = validDate(referenceDate) || new Date();
    reference.setHours(12, 0, 0, 0);
    var todayKey = dateKey(reference);
    // Ignore future-dated/corrupt clock entries when describing progress.
    var allDays = collectActivityDays(sources).filter(function (key) {
      return key <= todayKey;
    });
    var sevenDayStart = dateKey(shiftDate(reference, -6));
    var thirtyDayStart = dateKey(shiftDate(reference, -29));
    var recentSeven = allDays.filter(function (key) {
      return key >= sevenDayStart && key <= todayKey;
    });
    var recentThirty = allDays.filter(function (key) {
      return key >= thirtyDayStart && key <= todayKey;
    });
    var lastActivity = allDays.length ? allDays[allDays.length - 1] : null;
    var previousActivity = allDays.length > 1 ? allDays[allDays.length - 2] : null;
    var daysSinceLastActivity = lastActivity ? dayDifference(lastActivity, todayKey) : null;
    var gapBeforeReturn = lastActivity && previousActivity
      ? dayDifference(previousActivity, lastActivity) : null;
    var observations = [];
    var baseline = allDays.length
      ? 'recorded-history-available'
      : 'building-from-existing-records';

    if (!allDays.length) {
      observations.push({
        type: 'insufficient-history',
        confidence: 'limited',
        message: 'Praxi is still building a picture from recorded activity. No pattern has been inferred yet.'
      });
    } else {
      observations.push({
        type: 'activity-baseline',
        confidence: 'recorded',
        value: allDays.length,
        message: allDays.length + ' distinct day' + (allDays.length === 1 ? '' : 's') +
          ' with recorded meaningful activity in the available history.'
      });

      if (recentSeven.length >= 3) {
        observations.push({
          type: 'consistency-rhythm',
          confidence: 'recorded',
          value: recentSeven.length,
          message: 'Meaningful activity was recorded on ' + recentSeven.length +
            ' of the last 7 days.'
        });
      } else if (recentSeven.length > 0) {
        observations.push({
          type: 'rhythm-building',
          confidence: 'recorded',
          value: recentSeven.length,
          message: 'Meaningful activity was recorded on ' + recentSeven.length +
            ' of the last 7 days. Praxi will keep observing before drawing a wider pattern.'
        });
      }

      if (daysSinceLastActivity !== null && daysSinceLastActivity <= 7 &&
          gapBeforeReturn !== null && gapBeforeReturn >= 7) {
        observations.push({
          type: 'return-after-gap',
          confidence: 'recorded',
          gapDays: gapBeforeReturn,
          message: 'You have recorded meaningful activity again after a ' +
            gapBeforeReturn + '-day gap.'
        });
      }

      if (allDays.length >= 7) {
        observations.push({
          type: 'milestone',
          milestone: 'seven-active-days',
          value: 7,
          confidence: 'recorded',
          message: 'A milestone: 7 distinct days of meaningful activity are now in your recorded history.'
        });
      }
      if (allDays.length >= 30) {
        observations.push({
          type: 'milestone',
          milestone: 'thirty-active-days',
          value: 30,
          confidence: 'recorded',
          message: 'A milestone: 30 distinct days of meaningful activity are now in your recorded history.'
        });
      }
    }

    return {
      generatedAt: new Date().toISOString(),
      referenceDate: todayKey,
      baseline: baseline,
      history: {
        firstRecordedActivity: allDays.length ? allDays[0] : null,
        lastRecordedActivity: lastActivity,
        previousRecordedActivity: previousActivity,
        daysSinceLastActivity: daysSinceLastActivity,
        totalDistinctActiveDays: allDays.length
      },
      recent: {
        sevenDayStart: sevenDayStart,
        sevenDayEnd: todayKey,
        sevenDayActiveDays: recentSeven.length,
        thirtyDayStart: thirtyDayStart,
        thirtyDayEnd: todayKey,
        thirtyDayActiveDays: recentThirty.length
      },
      observations: observations
    };
  }

  root.PraxiGrowthIntelligence = Object.freeze({
    version: 1,
    previousWeekRange: previousWeekRange,
    summarizeRange: function (store, range) {
      if (!store || !range) return null;
      return summarizeRange(collectSources(store), range);
    },
    buildWeeklyAssessment: buildWeeklyAssessment,
    buildGrowthSignals: buildGrowthSignals
  });
})(typeof window !== 'undefined' ? window : this);
