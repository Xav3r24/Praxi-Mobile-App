/* =========================================================
   PRAXI PERSONALITY ENGINE
   ---------------------------------------------------------
   Shared, event-driven source of truth for Praxi's expression,
   artwork, framing and presentation priority.

   Keep event IDs stable. UI surfaces should resolve an event
   rather than infer Praxi's mood from message wording.
   ========================================================= */
(function (root) {
  'use strict';

  var EVENTS = {
    'greeting.time.lateNight': {
      category: 'greeting', expression: 'sleepy',
      artwork: ['assets/praxi-deep sleep.png', 'assets/nightCalm.png'],
      framing: 'full-body', priority: 'low'
    },
    'greeting.time.morning': {
      category: 'greeting', expression: 'awake',
      artwork: ['assets/morningAwake.png', 'assets/morningAwake2.png'],
      framing: 'full-body', priority: 'normal'
    },
    'greeting.time.afternoon': {
      category: 'greeting', expression: 'curious',
      artwork: ['assets/afternoonFocused.png', 'assets/afternoonChill.png', 'assets/afternoonCurious.png'],
      framing: 'full-body', priority: 'normal'
    },
    'greeting.time.evening': {
      category: 'greeting', expression: 'reflective',
      artwork: ['assets/eveningReflective.png', 'assets/eveningConcerned.png', 'assets/eveningTired.png'],
      framing: 'full-body', priority: 'normal'
    },
    'greeting.time.night': {
      category: 'greeting', expression: 'calm',
      artwork: ['assets/nightCalm.png', 'assets/nightCurious.png', 'assets/praxi-sleepy.png'],
      framing: 'full-body', priority: 'low'
    },
    'greeting.time.earlyMorning': {
      category: 'greeting', expression: 'awake',
      artwork: ['assets/morningAwake.png', 'assets/morningAwake2.png'],
      framing: 'full-body', priority: 'normal'
    },
    'greeting.time.lateMorning': {
      category: 'greeting', expression: 'curious',
      artwork: ['assets/morningAwake2.png', 'assets/morningAwake.png'],
      framing: 'full-body', priority: 'normal'
    },
    'greeting.time.earlyAfternoon': {
      category: 'greeting', expression: 'focused',
      artwork: ['assets/afternoonFocused.png', 'assets/afternoonCurious.png'],
      framing: 'full-body', priority: 'normal'
    },
    'greeting.time.lateAfternoon': {
      category: 'greeting', expression: 'chill',
      artwork: ['assets/afternoonChill.png', 'assets/afternoonCurious.png'],
      framing: 'full-body', priority: 'normal'
    },
    'greeting.time.veryLate': {
      category: 'greeting', expression: 'calm',
      artwork: ['assets/nightCalm.png', 'assets/nightCurious.png'],
      framing: 'full-body', priority: 'low'
    },
    'reminder.rhapsody': {
      category: 'rhapsody', expression: 'awake',
      artwork: ['assets/morningAwake.png', 'assets/praxi-closeup.png'],
      framing: 'face-and-hands', priority: 'high',
      route: 'rhapsody'
    },
    'reminder.break': {
      category: 'break', expression: 'calm',
      artwork: ['assets/afternoonChill.png', 'assets/nightCalm.png'],
      framing: 'full-body', priority: 'normal'
    },
    'reminder.work': {
      category: 'work', expression: 'focused',
      artwork: ['assets/afternoonFocused.png'],
      framing: 'full-body', priority: 'normal'
    },
    'goals.progress': {
      category: 'goals', expression: 'curious',
      artwork: ['assets/afternoonCurious.png', 'assets/afternoonFocused.png'],
      framing: 'full-body', priority: 'normal',
      route: 'daily-goals'
    },
    'goals.completed': {
      category: 'goals', expression: 'happy',
      artwork: ['assets/InShot_20261221_215139755.png'],
      framing: 'face-closeup', priority: 'high',
      route: 'daily-goals'
    },
    'goals.allCompleted': {
      category: 'goals', expression: 'excited',
      artwork: ['assets/InShot_20261221_215139755.png'],
      framing: 'face-and-hands', priority: 'high',
      route: 'daily-goals'
    },
    'rhapsody.completed': {
      category: 'rhapsody', expression: 'happy',
      artwork: ['assets/InShot_20261221_215139755.png'],
      framing: 'face-closeup', priority: 'high',
      route: 'rhapsody'
    },
    'rhapsody.missed': {
      category: 'rhapsody', expression: 'concerned',
      artwork: ['assets/eveningConcerned.png', 'assets/eveningTired.png'],
      framing: 'face-closeup', priority: 'normal',
      route: 'rhapsody'
    },
    'goals.reminder': {
      category: 'goals', expression: 'focused',
      artwork: ['assets/afternoonFocused.png', 'assets/afternoonCurious.png'],
      framing: 'full-body', priority: 'normal',
      route: 'daily-goals'
    },
    'goals.addPrompt': {
      category: 'goals', expression: 'curious',
      artwork: ['assets/afternoonCurious.png', 'assets/praxi-closeup.png'],
      framing: 'face-and-hands', priority: 'normal',
      route: 'daily-goals'
    },
    'device.screenBreak': {
      category: 'device-awareness', expression: 'tired',
      artwork: ['assets/eveningTired.png', 'assets/eveningConcerned.png'],
      framing: 'face-closeup', priority: 'normal'
    },
    'device.screenTime': {
      category: 'device-awareness', expression: 'concerned',
      artwork: ['assets/eveningConcerned.png', 'assets/nightCalm.png'],
      framing: 'face-closeup', priority: 'normal'
    },
    'device.appUsage': {
      category: 'device-awareness', expression: 'curious',
      artwork: ['assets/afternoonCurious.png', 'assets/afternoonFocused.png'],
      framing: 'face-and-hands', priority: 'low'
    },
    'device.dailyRecap': {
      category: 'device-awareness', expression: 'reflective',
      artwork: ['assets/eveningReflective.png', 'assets/nightCalm.png'],
      framing: 'full-body', priority: 'low'
    },
    'device.general': {
      category: 'device-awareness', expression: 'calm',
      artwork: ['assets/nightCalm.png'],
      framing: 'full-body', priority: 'low'
    },
    'growth.weeklyReview': {
      category: 'growth', expression: 'reflective',
      artwork: ['assets/morningAwake2.png', 'assets/eveningReflective.png', 'assets/praxi-closeup.png'],
      framing: 'full-body', priority: 'normal',
      route: 'growth'
    },
    'companion.manualSummon': {
      category: 'companion', expression: 'curious',
      artwork: ['assets/praxi-closeup.png', 'assets/afternoonCurious.png'],
      framing: 'face-closeup', priority: 'normal'
    },
    'companion.scheduledSummon': {
      category: 'companion', expression: 'awake',
      artwork: ['assets/morningAwake.png', 'assets/afternoonFocused.png'],
      framing: 'full-body', priority: 'normal'
    },
    'companion.resting': {
      category: 'companion', expression: 'calm',
      artwork: ['assets/praxi-icon.png'],
      framing: 'icon', priority: 'low'
    }
  };

  var FALLBACK = {
    id: 'default',
    category: 'general',
    expression: 'normal',
    artwork: ['assets/praxi-icon.png'],
    framing: 'icon',
    priority: 'low'
  };

  function hash(value) {
    var s = String(value == null ? '' : value);
    var h = 0;
    for (var i = 0; i < s.length; i += 1) {
      h = ((h << 5) - h + s.charCodeAt(i)) | 0;
    }
    return Math.abs(h);
  }

  function resolve(eventId, context) {
    var source = EVENTS[eventId] || FALLBACK;
    var result = {};
    Object.keys(source).forEach(function (key) {
      result[key] = Array.isArray(source[key]) ? source[key].slice() : source[key];
    });
    result.id = EVENTS[eventId] ? eventId : 'default';
    if (context && typeof context === 'object') {
      Object.keys(context).forEach(function (key) {
        if (key === 'message' || key === 'data' || key === 'timestamp') {
          result[key] = context[key];
        }
      });
    }
    return result;
  }

  function selectArtwork(eventId, seed) {
    var event = resolve(eventId);
    var artwork = event.artwork;
    if (!artwork || !artwork.length) return FALLBACK.artwork[0];
    return artwork[hash(seed == null ? eventId : seed) % artwork.length];
  }

  function timeEvent(periodKey) {
    var key = 'greeting.time.' + String(periodKey || 'morning');
    return resolve(EVENTS[key] ? key : 'greeting.time.morning');
  }

  root.PraxiPersonality = Object.freeze({
    version: 1,
    resolve: resolve,
    selectArtwork: selectArtwork,
    timeEvent: timeEvent,
    hasEvent: function (eventId) {
      return Object.prototype.hasOwnProperty.call(EVENTS, eventId);
    },
    eventIds: function () {
      return Object.keys(EVENTS);
    }
  });
})(typeof window !== 'undefined' ? window : this);
