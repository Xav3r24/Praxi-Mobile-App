/* =========================================================
   PRAXI INTELLIGENCE — CONTEXTUAL HOME COMPANION
   ---------------------------------------------------------
   Turns existing goals, Rhapsody and time-of-day state into
   one calm, useful home-card decision. No network, tracking,
   or new permissions. The engine only reads app-owned state.
   ========================================================= */
(function (root) {
  'use strict';

  function safeArray(value) {
    return Array.isArray(value) ? value.filter(function (item) {
      return typeof item === 'string' && item.trim();
    }) : [];
  }

  function choose(pool, fallback) {
    var list = safeArray(pool);
    if (!list.length) return fallback;
    return list[Math.floor(Math.random() * list.length)];
  }

  function currentPeriod(hour) {
    if (hour < 5) return 'lateNight';
    if (hour < 8) return 'earlyMorning';
    if (hour < 12) return 'lateMorning';
    if (hour < 14) return 'earlyAfternoon';
    if (hour < 17) return 'lateAfternoon';
    if (hour < 20) return 'evening';
    if (hour < 22) return 'veryLate';
    return 'night';
  }

  function makeCard(eventId, label, emoji, message, route, period, seed) {
    var personality = root.PraxiPersonality;
    var image = personality && typeof personality.selectArtwork === 'function'
      ? personality.selectArtwork(eventId, seed || eventId)
      : 'assets/praxi-closeup.png';
    return {
      eventId: eventId,
      label: label,
      emoji: emoji,
      text: message,
      image: image,
      action: route ? {
        label: route === 'rhapsody' ? 'Read Rhapsody' : route === 'focus' ? 'Return to Focus' : 'Open Daily Goals',
        page: route
      } : null,
      period: period
    };
  }

  // Keep the home card's language and visual cue aligned with the same
  // eight-part day used by native tray reminders and floating greetings.
  function greetingPresentation(period) {
    var presentation = {
      lateNight: { label: 'LATE NIGHT', emoji: '🌙' },
      earlyMorning: { label: 'EARLY MORNING', emoji: '🌅' },
      lateMorning: { label: 'LATE MORNING', emoji: '☀️' },
      earlyAfternoon: { label: 'EARLY AFTERNOON', emoji: '🌤️' },
      lateAfternoon: { label: 'LATE AFTERNOON', emoji: '🌤️' },
      evening: { label: 'EVENING', emoji: '🌆' },
      veryLate: { label: 'WINDING DOWN', emoji: '🌇' },
      night: { label: 'NIGHT', emoji: '🌙' }
    };
    return presentation[period] || presentation.earlyMorning;
  }

  function createHomeCard(store, messages, date) {
    if (!store || typeof store.getRhapsodyStatus !== 'function') return null;

    var now = date instanceof Date ? date : new Date();
    var hour = now.getHours();
    var period = currentPeriod(hour);
    var status = store.getRhapsodyStatus() || {};
    var goalsState = typeof store.ensureCurrentDay === 'function'
      ? store.ensureCurrentDay() : store.getGoals();
    var today = goalsState && goalsState.today ? goalsState.today : {};
    var goals = Array.isArray(today.goals) ? today.goals : [];
    var total = goals.length;
    var done = goals.filter(function (goal) {
      return goal && goal.completed;
    }).length;
    var remaining = total - done;
    var pools = messages || {};
    var goalMessages = pools.dailyGoals || {};

    // A running or paused Focus session takes priority over ordinary prompts.
    // Praxi protects the user's chosen attention instead of competing for it.
    var focusState = null;
    try {
      focusState = JSON.parse(root.localStorage.getItem('praxiFocusSessionV1') || 'null');
    } catch (ignored) {}
    if (focusState && (focusState.status === 'running' || focusState.status === 'paused')) {
      var intention = typeof focusState.intention === 'string' ? focusState.intention.trim() : '';
      var focusText = focusState.status === 'running'
        ? (intention ? 'You are giving this time to ' + intention + '. Stay with it. I will keep things quiet. 💙'
          : 'Your focus session is underway. Stay with the one thing in front of you. I will keep things quiet. 💙')
        : 'Your focus session is paused. Take the time you need, then return when you are ready.';
      return makeCard(focusState.status === 'running' ? 'focus.active' : 'focus.paused',
        'FOCUS SESSION', '⏱️', focusText, 'focus', period,
        focusState.status + ':' + intention);
    }

    // Late night is deliberately quiet. Praxi does not turn an
    // unfinished checklist or unread devotional into a midnight scold.
    if (period === 'lateNight' || period === 'veryLate' || period === 'night') {
      if (total > 0 && remaining === 0 && status.read) {
        return makeCard('goals.allCompleted', 'A GOOD DAY', '🌙',
          'You have made room for what mattered today. Let the day settle, and rest well. 💙',
          null, period, today.date);
      }
      var nightPool = pools.timeMessages && pools.timeMessages[period];
      var nightText = choose(nightPool, 'The day can rest now. Take care of yourself. 🌙');
      return makeCard('greeting.time.' + period, 'WINDING DOWN', '🌙',
        nightText, null, period, now.toDateString());
    }

    // Rhapsody gets a gentle morning-to-evening prompt only while unread.
    if (!status.read && hour >= 7 && hour < 20) {
      return makeCard('reminder.rhapsody', 'RHAPSODY', '📖',
        choose(pools.rhapsody, 'Today’s Rhapsody is here whenever you are ready. 📖'),
        'rhapsody', period, today.date || now.toDateString());
    }

    if (total > 0 && remaining === 0) {
      return makeCard('goals.allCompleted', 'GOALS COMPLETE', '🎉',
        choose(goalMessages.allCompleted, 'You completed every goal today. Take a moment to enjoy that progress. 🎉'),
        null, period, today.date);
    }

    if (total > 0 && done > 0) {
      var partial = choose(goalMessages.partialProgress,
        done + ' of ' + total + ' goals completed. Keep the next step small and steady. 🎯');
      partial = partial.replace(/\{done\}/g, String(done)).replace(/\{total\}/g, String(total));
      return makeCard('goals.progress', 'DAILY PROGRESS', '🎯',
        partial, 'daily-goals', period, today.date + ':' + done);
    }

    if (total > 0 && remaining > 0) {
      return makeCard('goals.reminder', 'DAILY GOALS', '🎯',
        choose(goalMessages.firstReminder, 'Your goals are ready when you are. Which one matters most right now? 🎯'),
        'daily-goals', period, today.date);
    }

    if (total === 0 && hour >= 8 && hour < 19) {
      return makeCard('goals.addPrompt', 'SET YOUR DIRECTION', '✨',
        choose(goalMessages.noGoals, 'What is one thing you would like to make time for today? ✨'),
        'daily-goals', period, today.date || now.toDateString());
    }

    var timePool = pools.timeMessages && pools.timeMessages[period];
    var greeting = greetingPresentation(period);
    return makeCard('greeting.time.' + period, greeting.label, greeting.emoji,
      choose(timePool, 'Small steps still count. Let’s make today worthwhile.'),
      null, period, now.toDateString());
  }

  root.PraxiIntelligence = Object.freeze({
    version: 1,
    createHomeCard: createHomeCard,
    currentPeriod: currentPeriod
  });
})(typeof window !== 'undefined' ? window : this);
