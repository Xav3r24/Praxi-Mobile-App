/* =========================================================
   PRAXI GROWTH EXPERIENCE
   ---------------------------------------------------------
   Presents the offline growth engine's verified observations
   as a calm, readable weekly report and Praxiom reflection.
   No new tracking, fabricated history, or network dependency.
   ========================================================= */
(function (root) {
  'use strict';

  function byId(id) { return root.document && root.document.getElementById(id); }

  function escapeText(value) {
    return String(value == null ? '' : value);
  }

  function formatDate(value, options) {
    if (!value) return 'Not available';
    var parts = String(value).split('-').map(Number);
    if (parts.length !== 3 || parts.some(function (part) { return !part; })) return value;
    var date = new Date(parts[0], parts[1] - 1, parts[2], 12);
    return date.toLocaleDateString(undefined, options || { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function reflectionFor(weekly, signals) {
    var observations = signals && Array.isArray(signals.observations) ? signals.observations : [];
    var weeklySummary = weekly && weekly.summary ? weekly.summary : {};
    var returning = observations.find(function (item) { return item.type === 'return-after-gap'; });
    var rhythm = observations.find(function (item) {
      return item.type === 'consistency-rhythm' || item.type === 'rhythm-building';
    });
    var milestone = observations.find(function (item) { return item.type === 'milestone'; });

    if (!signals || signals.baseline === 'building-from-existing-records') {
      return {
        headline: 'We are building your picture.',
        message: 'I am only going to draw conclusions from activity Praxi has actually recorded. As more of your journey is captured, I will be able to recognise patterns with greater confidence.',
        artwork: 'companion.resting'
      };
    }
    if (returning) {
      return {
        headline: 'Your return matters.',
        message: 'The records show you have been active again after a ' + returning.gapDays + '-day gap. You do not need to make up for the time away. Let this be a fresh point to continue from.',
        artwork: 'greeting.time.morning'
      };
    }
    if (milestone) {
      return {
        headline: 'A milestone worth noticing.',
        message: milestone.message + ' This is a record of your effort, not a finish line. Keep building at a pace you can sustain.',
        artwork: 'goals.completed'
      };
    }
    if (rhythm) {
      return {
        headline: 'A rhythm is taking shape.',
        message: rhythm.message + ' I will keep paying attention to the pattern, while leaving room for real life and rest.',
        artwork: 'goals.progress'
      };
    }
    if (weeklySummary.hasRecordedActivity) {
      return {
        headline: 'Your week has some footprints.',
        message: 'Last week includes ' + weeklySummary.recordedActiveDays + ' distinct day' +
          (weeklySummary.recordedActiveDays === 1 ? '' : 's') +
          ' with recorded activity. That is what the records show so far. We can build from there.',
        artwork: 'greeting.time.evening'
      };
    }
    return {
      headline: 'No recorded activity for that week.',
      message: 'I cannot tell from the available records what happened during this period, so I will not assume you were inactive. We can start with what gets recorded from here.',
      artwork: 'companion.resting'
    };
  }

  function setText(id, value) {
    var element = byId(id);
    if (element) element.textContent = escapeText(value);
  }

  function render() {
    var store = root.PraxiStore;
    var engine = root.PraxiGrowthIntelligence;
    if (!store || !engine) return false;

    var weekly = engine.buildWeeklyAssessment(store, new Date());
    var signals = engine.buildGrowthSignals(store, new Date());
    if (!weekly || !signals) return false;

    setText('growth-period', formatDate(weekly.period.start) + ' – ' + formatDate(weekly.period.end));
    setText('growth-active-days', weekly.summary.recordedActiveDays + ' / 7');
    setText('growth-goal-days', weekly.summary.goalProgressDays + ' days');
    setText('growth-rhapsody-days', weekly.summary.rhapsodyDays + ' days');
    setText('growth-total-days', signals.history.totalDistinctActiveDays);
    setText('growth-recent-days', signals.recent.sevenDayActiveDays + ' / 7');
    setText('growth-last-active', formatDate(signals.history.lastRecordedActivity));

    var comparison = weekly.comparison;
    var comparisonText = comparison.available
      ? (comparison.activeDayDifference === 0
        ? 'Your recorded active days matched the week before.'
        : 'Recorded active days ' + (comparison.direction === 'increased' ? 'increased' : 'decreased') +
          ' by ' + Math.abs(comparison.activeDayDifference) + ' compared with the week before.')
      : 'There is not enough recorded activity in both weeks to make a fair comparison.';
    setText('growth-comparison', comparisonText);

    var reflection = reflectionFor(weekly, signals);
    setText('growth-reflection-title', reflection.headline);
    setText('growth-reflection-message', reflection.message);

    var artwork = 'assets/praxi-closeup.png';
    var personality = root.PraxiPersonality;
    if (personality && typeof personality.selectArtwork === 'function') {
      artwork = personality.selectArtwork(reflection.artwork, weekly.period.end + ':' + reflection.headline);
    }
    var image = byId('growth-praxiom-art');
    if (image) image.src = artwork;

    var list = byId('growth-observations');
    if (list) {
      list.textContent = '';
      var items = (weekly.observations || []).concat(signals.observations || []);
      var seen = new Set();
      items.forEach(function (item) {
        if (!item || !item.message || seen.has(item.message)) return;
        seen.add(item.message);
        var li = root.document.createElement('li');
        li.textContent = item.message;
        list.appendChild(li);
      });
      if (!items.length) {
        var empty = root.document.createElement('li');
        empty.textContent = 'Praxi is still building a picture from the activity recorded on this device.';
        list.appendChild(empty);
      }
    }

    var summon = byId('growth-praxiom-summon');
    if (summon && !summon.dataset.bound) {
      summon.dataset.bound = 'true';
      summon.addEventListener('click', function () {
        var native = root.PraxiNative;
        var status = byId('growth-companion-status');
        if (!native || typeof native.showFloatingCompanion !== 'function') {
          if (status) status.textContent = 'The floating companion is not available in this app session.';
          return;
        }
        try {
          native.showFloatingCompanion(
            reflection.message,
            'growth',
            artwork.replace(/^assets\//, ''),
            false
          );
          if (status) status.textContent = 'Praxiom has been called. If the companion is enabled, it will appear over your current screen.';
        } catch (error) {
          if (status) status.textContent = 'Praxiom could not open the floating companion just now.';
        }
      });
    }

    var generated = byId('growth-generated-at');
    if (generated) generated.textContent = 'Updated ' + new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    return true;
  }

  root.PraxiGrowthExperience = Object.freeze({
    render: render,
    reflectionFor: reflectionFor,
    formatDate: formatDate
  });
})(typeof window !== 'undefined' ? window : this);
