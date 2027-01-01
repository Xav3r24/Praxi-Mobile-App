/* =========================================================
   PRAXI MOBILE — CHROME BEHAVIOR
   ---------------------------------------------------------
   - Sidebar drawer toggling
   - Notifications page (time-of-day message schedule)
   - Moments page (moment ledger)
   - Widget section: preview + allow toggle (+ native sync)
   ========================================================= */
(function () {
  'use strict';

  function boot() {
    var sidebar = document.querySelector('.sidebar');
    var btn = document.getElementById('mobileMenuButton');
    var overlay = document.getElementById('mobileOverlay');

    function openDrawer() {
      if (sidebar) sidebar.classList.add('open');
      if (overlay) overlay.classList.add('show');
    }
    function closeDrawer() {
      if (sidebar) sidebar.classList.remove('open');
      if (overlay) overlay.classList.remove('show');
    }

    if (btn) {
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        if (sidebar && sidebar.classList.contains('open')) closeDrawer();
        else openDrawer();
      });
    }
    if (overlay) overlay.addEventListener('click', closeDrawer);

    Array.prototype.forEach.call(document.querySelectorAll('.nav-item'), function (item) {
      item.addEventListener('click', function () {
        closeDrawer();
        refreshDynamic();
      });
    });

    initPullToRefresh();
    initWidgetSection();
    consumeLaunchRoute();
    pushRemindersToNative();
    refreshDynamic();
    updateGreeting();
    refreshNativeDeviceUsage();

    setInterval(refreshDynamic, 20000);
    // Keep the greeting in step with the clock, and re-check it
    // whenever the app comes back to the foreground.
    setInterval(updateGreeting, 30000);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) { updateGreeting(); refreshNativeDeviceUsage(); }
    });
    window.addEventListener('focus', function () { updateGreeting(); refreshNativeDeviceUsage(); });
    window.addEventListener('praxi:name-changed', function () {
      lastHomeMessageContext = '';
      updateGreeting();
      refreshDynamic();
      if (window.PraxiWidgetSync && typeof window.PraxiWidgetSync.refresh === 'function') window.PraxiWidgetSync.refresh();
    });
  }


  function initPullToRefresh() {
    if (document.getElementById('praxi-pull-refresh')) return;
    var indicator = document.createElement('div');
    indicator.id = 'praxi-pull-refresh';
    indicator.className = 'praxi-pull-refresh';
    indicator.innerHTML = '<span class="praxi-pull-refresh-spinner" aria-hidden="true"></span><span class="praxi-pull-refresh-label">Pull to refresh</span>';
    document.body.appendChild(indicator);
    var startY = 0, pullDistance = 0, tracking = false, refreshing = false;
    var threshold = 82, label = indicator.querySelector('.praxi-pull-refresh-label');
    document.addEventListener('touchstart', function (event) {
      if (refreshing || !event.touches || event.touches.length !== 1) return;
      var node = event.target;
      while (node && node !== document.body && node !== document.documentElement) {
        if (node.scrollTop > 0) return;
        node = node.parentElement;
      }
      var scrollTop = document.scrollingElement ? document.scrollingElement.scrollTop : window.pageYOffset;
      if (scrollTop > 0) return;
      startY = event.touches[0].clientY; pullDistance = 0; tracking = true;
    }, { passive: true });
    document.addEventListener('touchmove', function (event) {
      if (!tracking || refreshing || !event.touches || event.touches.length !== 1) return;
      var delta = event.touches[0].clientY - startY;
      if (delta <= 0) { tracking = false; indicator.classList.remove('visible'); return; }
      pullDistance = Math.min(delta * 0.58, 112);
      indicator.style.transform = 'translate(-50%, ' + Math.max(-48, -48 + pullDistance) + 'px)';
      indicator.classList.add('visible');
      label.textContent = pullDistance >= threshold ? 'Release to refresh' : 'Pull to refresh';
    }, { passive: true });
    document.addEventListener('touchend', function () {
      if (!tracking) return; tracking = false;
      if (pullDistance >= threshold && !refreshing) {
        refreshing = true; indicator.classList.add('refreshing');
        label.textContent = 'Refreshing Praxi…'; indicator.style.transform = 'translate(-50%, 12px)';
        Promise.resolve(window.PraxiStore && window.PraxiStore.ready ? window.PraxiStore.ready() : null)
          .then(function () {
            if (typeof refreshDynamic === 'function') refreshDynamic();
            window.dispatchEvent(new CustomEvent('praxi:refresh'));
            if (window.PraxiWidgetSync && typeof window.PraxiWidgetSync.refresh === 'function') window.PraxiWidgetSync.refresh();
            return new Promise(function (resolve) { setTimeout(resolve, 650); });
          })
          .catch(function (error) { console.warn('[refresh] Pull refresh failed', error); })
          .then(function () {
            refreshing = false; indicator.classList.remove('refreshing', 'visible');
            indicator.style.transform = 'translate(-50%, -48px)'; label.textContent = 'Pull to refresh';
          });
      } else { indicator.classList.remove('visible'); indicator.style.transform = 'translate(-50%, -48px)'; }
      pullDistance = 0;
    }, { passive: true });
  }

  /* ---------------- helpers ---------------- */

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var PERIODS = [
    { key: 'lateNight', label: 'Late night', from: 0, to: 5, range: '12:00am – 5:00am', icon: '🌙' },
    { key: 'earlyMorning', label: 'Early morning', from: 5, to: 8, range: '5:00am – 8:00am', icon: '🌅' },
    { key: 'lateMorning', label: 'Late morning', from: 8, to: 12, range: '8:00am – 12:00pm', icon: '☀️' },
    { key: 'earlyAfternoon', label: 'Early afternoon', from: 12, to: 14, range: '12:00pm – 2:00pm', icon: '🌤️' },
    { key: 'lateAfternoon', label: 'Late afternoon', from: 14, to: 17, range: '2:00pm – 5:00pm', icon: '🌤️' },
    { key: 'evening', label: 'Evening', from: 17, to: 20, range: '5:00pm – 8:00pm', icon: '🌆' },
    { key: 'veryLate', label: 'Very late', from: 20, to: 22, range: '8:00pm – 10:00pm', icon: '🌙' },
    { key: 'night', label: 'Night', from: 22, to: 24, range: '10:00pm – 12:00am', icon: '🌙' }
  ];

  function currentPeriod() {
    var h = new Date().getHours();
    for (var i = 0; i < PERIODS.length; i++) {
      if (h >= PERIODS[i].from && h < PERIODS[i].to) return PERIODS[i];
    }
    return PERIODS[PERIODS.length - 1];
  }

  /* ---------------- Home greeting (live, time-of-day aware) ------- */

  // Greeting wording is derived from the same period model the rest
  // of Praxi uses, so it always matches the current time.
  function greetingFor(periodKey) {
    switch (periodKey) {
      case 'afternoon':
      case 'earlyAfternoon':
      case 'lateAfternoon':
        return 'Good afternoon';
      case 'evening':
      case 'veryLate':
      case 'night':
        return 'Good evening';
      // Late night (12am–5am) is still morning, so 3am reads
      // "Good morning" rather than a flat hello.
      case 'lateNight':
      case 'earlyMorning':
      case 'lateMorning':
      case 'morning':
      default:
        return 'Good morning';
    }
  }

  function updateGreeting() {
    var el = document.getElementById('home-greeting');
    if (!el) return;
    var userName = window.PraxiStore && window.PraxiStore.getUserName ? window.PraxiStore.getUserName() : '';
    var text = greetingFor(currentPeriod().key) + (userName ? ', ' + userName : '') + '.';
    if (el.textContent !== text) el.textContent = text;
  }

  function poolFor(messages, key) {
    if (messages && messages.timeMessages && Array.isArray(messages.timeMessages[key])) {
      return messages.timeMessages[key];
    }
    return [];
  }

  function pickMessage(messages, key) {
    var pool = poolFor(messages, key);
    if (pool.length) return pool[Math.floor(Math.random() * pool.length)];
    if (messages && Array.isArray(messages.greetings) && messages.greetings.length) {
      return messages.greetings[Math.floor(Math.random() * messages.greetings.length)];
    }
    return 'Small steps still count.';
  }

  var lastHomeMessageContext = '';

  // Refresh the home companion when meaningful context changes, not on
  // every 20-second dashboard refresh. This keeps the card responsive to
  // completed goals, Rhapsody reads, and period changes without flicker.
  function homeMessageContextKey() {
    var store = window.PraxiStore;
    var period = currentPeriod().key;
    var status = store && typeof store.getRhapsodyStatus === 'function'
      ? (store.getRhapsodyStatus() || {}) : {};
    var state = store && typeof store.ensureCurrentDay === 'function'
      ? store.ensureCurrentDay() : null;
    var today = state && state.today ? state.today : {};
    var goals = Array.isArray(today.goals) ? today.goals : [];
    var completed = goals.filter(function (goal) {
      return goal && goal.completed;
    }).length;
    var focusStatus = 'idle';
    try {
      var focus = JSON.parse(localStorage.getItem('praxiFocusSessionV1') || 'null');
      if (focus && (focus.status === 'running' || focus.status === 'paused')) {
        focusStatus = focus.status + ':' + (focus.intention || '');
      }
    } catch (ignored) {}
    return [period, today.date || '', status.read ? 'read' : 'unread',
      goals.length, completed, focusStatus].join('|');
  }

  function refreshDynamic() {
    if (!window.PraxiStore || !window.PraxiStore.ready) return;
    window.PraxiStore.ready().then(function () {
      updateGreeting();
      renderNotifications();
      renderMoments();
      var contextKey = homeMessageContextKey();
      if (contextKey !== lastHomeMessageContext) {
        renderPraxiMessage(window.PraxiStore.getMessages(), currentPeriod());
        lastHomeMessageContext = contextKey;
      }
    });
  }

  /* ---------------- Widget preview (icon + style + action) ------- */

  // Pet art per time-of-day period. The early hours use the sleepy
  // Praxi, mornings use the bright/awake one, and so on.
  var PERIOD_ART = {
    lateNight: ['assets/praxi-deep sleep.png', 'assets/nightCalm.png'],
    earlyMorning: ['assets/morningAwake.png', 'assets/morningAwake2.png'],
    lateMorning: ['assets/morningAwake.png', 'assets/morningAwake2.png'],
    earlyAfternoon: ['assets/afternoonFocused.png', 'assets/afternoonCurious.png'],
    lateAfternoon: ['assets/afternoonChill.png', 'assets/afternoonCurious.png'],
    evening: ['assets/eveningReflective.png', 'assets/eveningConcerned.png', 'assets/eveningTired.png'],
    veryLate: ['assets/nightCalm.png', 'assets/nightCurious.png'],
    night: ['assets/nightCalm.png', 'assets/nightCurious.png', 'assets/praxi-sleepy.png']
  };

  var PERIOD_EMOJI = {
    lateNight: '🌙', earlyMorning: '🌅', lateMorning: '☀️',
    earlyAfternoon: '🌤️', lateAfternoon: '🌤️',
    evening: '🌆', veryLate: '🌙', night: '🌙'
  };

  // A small set of widescreen widget backgrounds, so different
  // messages get different looks instead of one flat card.
  var WIDGET_STYLES = [
    'radial-gradient(circle at 84% 14%, rgba(82,115,232,0.36), transparent 58%), linear-gradient(135deg, #151922, #10141b)',
    'radial-gradient(circle at 86% 16%, rgba(232,150,82,0.32), transparent 58%), linear-gradient(135deg, #1a1712, #14100c)',
    'radial-gradient(circle at 84% 14%, rgba(94,214,170,0.30), transparent 58%), linear-gradient(135deg, #121a18, #0e1513)',
    'radial-gradient(circle at 86% 16%, rgba(196,120,232,0.30), transparent 58%), linear-gradient(135deg, #181324, #110d1b)',
    'radial-gradient(circle at 84% 14%, rgba(232,110,150,0.30), transparent 58%), linear-gradient(135deg, #1c1218, #150d12)',
    'radial-gradient(circle at 84% 14%, rgba(120,170,240,0.34), transparent 58%), linear-gradient(135deg, #121824, #0d1119)'
  ];

  function hashString(s) {
    var h = 0;
    s = String(s == null ? '' : s);
    for (var i = 0; i < s.length; i++) {
      h = ((h << 5) - h + s.charCodeAt(i)) | 0;
    }
    return Math.abs(h);
  }

  function pickFrom(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  function widgetCardFor(messages, now) {
    // Rotate through the kinds of messages so the preview can show the
    // different widget states — and the buttons that come with some.
    var kinds = ['time'];
    var rhapsodyRead = false;
    try {
      rhapsodyRead = !!(window.PraxiStore &&
        window.PraxiStore.getRhapsodyStatus &&
        window.PraxiStore.getRhapsodyStatus().read);
    } catch (e) { /* use the safe unread fallback */ }
    if (!rhapsodyRead && messages &&
        Array.isArray(messages.rhapsody) && messages.rhapsody.length) {
      kinds.push('rhapsody');
    }
    var goals = messages && messages.dailyGoals ? messages.dailyGoals : null;
    var goalsPool = null;
    if (goals) {
      if (Array.isArray(goals.noGoals)) goalsPool = goals.noGoals;
      else if (Array.isArray(goals.firstReminder)) goalsPool = goals.firstReminder;
    }
    if (goalsPool && goalsPool.length) kinds.push('goals');

    var kind = pickFrom(kinds);

    if (kind === 'rhapsody') {
      return {
        text: pickFrom(messages.rhapsody),
        label: 'Rhapsody',
        emoji: '📖',
        image: 'assets/ROR LOGO.png',
        action: { label: 'Read Rhapsody', page: 'rhapsody' }
      };
    }

    if (kind === 'goals') {
      return {
        text: pickFrom(goalsPool),
        label: 'Daily Goals',
        emoji: '🎯',
        image: 'assets/Target.gif',
        action: { label: 'Open Daily Goals', page: 'daily-goals' }
      };
    }

    return {
      text: pickMessage(messages, now.key),
      label: now.label,
      emoji: PERIOD_EMOJI[now.key] || '🌙',
      image: window.PraxiPersonality
        ? window.PraxiPersonality.selectArtwork('greeting.time.' + now.key, now.key)
        : pickFrom(PERIOD_ART[now.key] || PERIOD_ART.morning),
      action: null
    };
  }

  function renderPraxiMessage(messages, now) {
    var cardEl = document.getElementById('praxiHomeMessage');
    var imageEl = document.getElementById('praxi-message-art');
    var labelEl = document.getElementById('praxi-message-label');
    var textEl = document.getElementById('praxi-message-text');
    var actionsEl = document.getElementById('praxi-message-actions');
    if (!cardEl || !textEl) return;

    var firstOpen = false;
    var previousText = '';
    try {
      firstOpen = localStorage.getItem('praxiHomeMessageShown') !== '1';
      previousText = localStorage.getItem('praxiHomeMessageText') || '';
    } catch (e) {}
    var card = firstOpen ? {
      text: "Small steps still count. Let's make today worthwhile.",
      label: 'Praxi', emoji: '✨', image: 'assets/praxi-closeup.png', action: null
    } : (
      window.PraxiIntelligence &&
      typeof window.PraxiIntelligence.createHomeCard === 'function'
        ? (window.PraxiIntelligence.createHomeCard(
            window.PraxiStore,
            messages || {},
            new Date()
          ) || widgetCardFor(messages || {}, now || currentPeriod()))
        : widgetCardFor(messages || {}, now || currentPeriod())
    );
    if (!firstOpen && card.text === previousText) {
      for (var attempt = 0; attempt < 5 && card.text === previousText; attempt++) {
        card = widgetCardFor(messages || {}, now || currentPeriod());
      }
      if (card.text === previousText) {
        card = {
          text: pickMessage(messages || {}, (now || currentPeriod()).key),
          label: (now || currentPeriod()).label,
          emoji: PERIOD_EMOJI[(now || currentPeriod()).key] || '🌤️',
          image: pickFrom(PERIOD_ART[(now || currentPeriod()).key] || PERIOD_ART.morning),
          action: null
        };
      }
    }
    if (labelEl) labelEl.textContent = (card.emoji || '✨') + '  ' + (card.label || 'Praxi');
    textEl.textContent = window.PraxiStore && window.PraxiStore.personalizeText
      ? window.PraxiStore.personalizeText(card.text || "Small steps still count. Let's make today worthwhile.")
      : (card.text || "Small steps still count. Let's make today worthwhile.");
    if (imageEl) imageEl.src = card.image || 'assets/praxi-closeup.png';
    cardEl.style.background = WIDGET_STYLES[hashString(card.text) % WIDGET_STYLES.length];
    if (actionsEl) {
      actionsEl.innerHTML = '';
      if (card.action) {
        var action = document.createElement('button');
        action.type = 'button';
        action.className = 'widget-preview-action';
        action.textContent = card.action.label;
        action.addEventListener('click', function () {
          if (typeof window.PraxiNav === 'function') window.PraxiNav(card.action.page);
        });
        actionsEl.appendChild(action);
      }
    }
    try {
      localStorage.setItem('praxiHomeMessageShown', '1');
      localStorage.setItem('praxiHomeMessageText', card.text || '');
    } catch (e) {}
  }

  function renderWidgetPreview(messages, now) {
    var preview = document.getElementById('widgetPreview');
    if (!preview) return;

    var icon = document.getElementById('widget-preview-icon');
    var period = document.getElementById('widget-preview-period');
    var msg = document.getElementById('widget-preview-message');
    var actions = document.getElementById('widget-preview-actions');

    var card = widgetCardFor(messages, now);

    if (icon) {
      icon.src = card.image;
      icon.alt = 'Praxi';
    }
    if (period) period.textContent = card.emoji + ' ' + card.label;
    if (msg) msg.textContent = window.PraxiStore && window.PraxiStore.personalizeText
      ? window.PraxiStore.personalizeText(card.text) : card.text;

    // Varied, message-specific background.
    preview.style.background =
      WIDGET_STYLES[hashString(card.text) % WIDGET_STYLES.length];

    if (actions) {
      actions.innerHTML = '';
      if (card.action) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'widget-preview-action';
        btn.textContent = card.action.label;
        btn.addEventListener('click', function () {
          if (typeof window.PraxiNav === 'function') {
            window.PraxiNav(card.action.page);
          }
        });
        actions.appendChild(btn);
      }
    }
  }

  /* ---------------- Notifications page ---------------- */

  function renderNotifications() {
    var messages = window.PraxiStore.getMessages();
    var now = currentPeriod();

    var periodEl = document.getElementById('notif-current-period');
    var msgEl = document.getElementById('notif-current-message');

    var current = pickMessage(messages, now.key);
    if (window.PraxiStore && window.PraxiStore.personalizeText) current = window.PraxiStore.personalizeText(current);
    if (periodEl) periodEl.textContent = now.icon + ' ' + now.label;
    if (msgEl) msgEl.textContent = current;

    renderWidgetPreview(messages, now);

    var schedule = document.getElementById('notif-schedule');
    if (!schedule) return;

    schedule.innerHTML = PERIODS.map(function (p) {
      var pool = poolFor(messages, p.key);
      var sample = pool.length ? pool[0] : '—';
      if (window.PraxiStore && window.PraxiStore.personalizeText) sample = window.PraxiStore.personalizeText(sample);
      var isNow = p.key === now.key;
      return '' +
        '<article class="notif-slot' + (isNow ? ' notif-slot-now' : '') + '">' +
          '<div class="notif-slot-head">' +
            '<span class="notif-slot-icon">' + p.icon + '</span>' +
            '<strong>' + escapeHtml(p.label) + '</strong>' +
            '<span class="notif-slot-range">' + escapeHtml(p.range) + '</span>' +
            (isNow ? '<span class="notif-badge">NOW</span>' : '') +
          '</div>' +
          '<p>' + escapeHtml(sample) + '</p>' +
          '<span class="notif-slot-count">' + pool.length + ' messages</span>' +
        '</article>';
    }).join('');
  }

  /* ---------------- Moments page ---------------- */

  function momentIcon(type) {
    var t = String(type || '').toLowerCase();
    if (t.indexOf('goal') >= 0) return '🎯';
    if (t.indexOf('rhapsody') >= 0 || t.indexOf('read') >= 0) return '📖';
    if (t.indexOf('pray') >= 0) return '🙏';
    if (t.indexOf('note') >= 0) return '📝';
    if (t.indexOf('break') >= 0) return '☕';
    return '🧠';
  }

  function momentSummary(m) {
    var d = m && m.data ? m.data : {};
    if (typeof d === 'string') return d;
    if (d.title) return d.title;
    if (d.topic) return d.topic;
    if (d.text) return String(d.text).slice(0, 80);
    if (m.type) return String(m.type).replace(/[-_]/g, ' ');
    return '';
  }

  function activityLabel(type) {
    var t = String(type || '').toLowerCase();
    if (t.indexOf('goal') >= 0) return { title: 'Goal completed', icon: '🎯' };
    if (t.indexOf('rhapsody') >= 0) return { title: 'Rhapsody completed', icon: '📖' };
    if (t.indexOf('break') >= 0 || t.indexOf('screen') >= 0 || t.indexOf('usage') >= 0) return { title: 'Device awareness', icon: '📱' };
    if (t.indexOf('prayer') >= 0 || t.indexOf('pray') >= 0) return { title: 'Prayer activity', icon: '🙏' };
    if (t.indexOf('greeting') >= 0) return { title: 'Praxi check-in', icon: '☀️' };
    return { title: String(type || 'Praxi activity').replace(/[-_.]/g, ' '), icon: momentIcon(type) };
  }

  function formatActivityDuration(minutes) {
    minutes = Math.max(0, Number(minutes) || 0);
    var hours = Math.floor(minutes / 60);
    var remainder = minutes % 60;
    return hours ? hours + 'h ' + remainder + 'm' : remainder + ' min';
  }

  function formatActivityDuration(minutes) {
    var value = Math.max(0, Math.floor(Number(minutes) || 0));
    var hours = Math.floor(value / 60);
    var remainder = value % 60;
    return hours ? hours + 'h ' + remainder + 'm' : value + ' min';
  }

  function refreshNativeDeviceUsage() {
    try {
      if (window.PraxiNative && typeof window.PraxiNative.refreshDeviceUsageSummary === 'function') {
        window.PraxiNative.refreshDeviceUsageSummary();
      }
    } catch (error) {
      console.warn('[device-awareness] Background usage refresh unavailable', error);
    }
  }

  window.PraxiRefreshDeviceUsage = renderMoments;

  function renderMoments() {
    var lists = document.querySelectorAll('#moments-list, #moments-page-list');
    if (!lists.length) return;
    var entries = (window.PraxiStore.getMoments() || []).map(function (m) {
      var label = activityLabel(m.type);
      var data = m.data || {};
      var detail = typeof data === 'string' ? data :
        (data.title || data.topic || data.text || (data.goalId ? 'A daily goal was completed.' : ''));
      var fullDetail = typeof data === 'string' ? data :
        (data.detail || data.description || data.text || data.topic || data.title || detail);
      if (String(m.type || '').toLowerCase().indexOf('rhapsody') >= 0 && data.streak) {
        detail = (detail ? detail + ' · ' : '') + data.streak + '-day streak';
        fullDetail = detail;
      }
      return {
        title: label.title, icon: label.icon,
        detail: detail || 'A new moment in your Praxi journey.',
        expandedDetail: fullDetail || 'Praxi recorded this moment in your activity history.',
        timestamp: new Date(m.timestamp).getTime() || 0
      };
    });

    try {
      if (window.PraxiNative && typeof window.PraxiNative.getNotificationSchedule === 'function') {
        var snapshot = JSON.parse(window.PraxiNative.getNotificationSchedule() || '{}');
        (snapshot.history || []).forEach(function (item) {
          var label = activityLabel(item.type);
          entries.push({
            title: item.title || label.title, icon: label.icon,
            detail: item.message || 'Praxi sent a reminder.',
            expandedDetail: item.message || 'A reminder was delivered by Praxi.',
            timestamp: Number(item.timestamp) || 0
          });
        });
      }
    } catch (e) { /* native notification history is optional */ }

    try {
      if (window.PraxiNative && typeof window.PraxiNative.getDeviceUsageSummary === 'function') {
        var usage = JSON.parse(window.PraxiNative.getDeviceUsageSummary() || '{}');
        if (usage.available && Number(usage.totalMinutes) > 0) {
          var minutes = Number(usage.totalMinutes);
          var apps = Array.isArray(usage.topApps) ? usage.topApps.slice(0, 5) : [];
          var appRows = apps.map(function (app, index) {
            var appMinutes = Math.max(0, Number(app.minutes) || 0);
            var share = minutes > 0 ? Math.max(3, Math.min(100, Math.round(appMinutes / minutes * 100))) : 0;
            return '<div class="screen-time-app">' +
              '<div class="screen-time-app-top"><span class="screen-time-rank">' + (index + 1) + '</span>' +
              '<strong>' + escapeHtml(app.name || 'App') + '</strong><span>' + formatActivityDuration(appMinutes) + '</span></div>' +
              '<div class="screen-time-track"><span style="width:' + share + '%"></span></div></div>';
          }).join('');
          var expanded = '<div class="screen-time-expanded"><div class="screen-time-expanded-head"><strong>Top apps today</strong><span>Most used</span></div>' +
            (appRows || '<p class="screen-time-empty">App-level usage is not available yet.</p>') +
            '<p class="screen-time-footnote">Usage is based on Android app-activity records for today.</p></div>';
          entries.push({
            title: 'Screen time today', icon: '📱',
            detail: formatActivityDuration(minutes) + ' of device use so far today.',
            expandedHtml: expanded,
            expandedDetail: 'Your total device use today is ' + formatActivityDuration(minutes) + '.',
            timestamp: Number(usage.timestamp) || Date.now(),
            screenTime: true
          });
        }
      }
    } catch (e) { /* usage access is optional */ }

    entries.sort(function (a, b) { return b.timestamp - a.timestamp; });
    var recent = entries.slice(0, 7);
    var markup;
    if (!recent.length) {
      markup = '<div class="activity-item activity-empty"><span class="activity-icon">🧠</span><div class="activity-content"><strong>Your activity will appear here</strong><span>Complete a goal, read Rhapsody or use Praxi to build your activity timeline.</span></div></div>';
    } else {
      markup = recent.map(function (item) {
        var when = item.timestamp ? new Date(item.timestamp).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
        var expanded = item.expandedHtml ||
          '<div class="activity-expanded-copy"><strong>Activity details</strong><p>' +
          escapeHtml(item.expandedDetail || item.detail) + '</p></div>';
        return '<div class="activity-entry' + (item.screenTime ? ' activity-entry-screen-time' : '') + '">' +
          '<button type="button" class="activity-item" aria-expanded="false"><span class="activity-icon">' + item.icon + '</span>' +
          '<span class="activity-content"><strong>' + escapeHtml(item.title) + '</strong><span>' + escapeHtml(item.detail) + '</span></span>' +
          '<time>' + escapeHtml(when) + '</time><span class="activity-chevron" aria-hidden="true">⌄</span></button>' +
          '<div class="activity-expanded" aria-hidden="true"><div class="activity-expanded-inner">' + expanded + '</div></div></div>';
      }).join('');
    }
    lists.forEach(function (list) {
      list.innerHTML = markup;
      list.querySelectorAll('.activity-entry > .activity-item').forEach(function (trigger) {
        trigger.addEventListener('click', function () {
          var entry = trigger.closest('.activity-entry');
          var panel = entry && entry.querySelector('.activity-expanded');
          if (!entry || !panel) return;
          var opening = !entry.classList.contains('is-open');
          entry.classList.toggle('is-open', opening);
          trigger.setAttribute('aria-expanded', String(opening));
          panel.setAttribute('aria-hidden', String(!opening));
        });
      });
    });
  }

  /* ---------------- Widget section ---------------- */

  function pushWidgetFlag(on) {
    try {
      if (window.PraxiNative && typeof window.PraxiNative.setWidgetEnabled === 'function') {
        window.PraxiNative.setWidgetEnabled(!!on);
      }
    } catch (e) { /* native bridge optional */ }
  }

  // Consume both navigation and stable event identity from native launches.
  function consumeLaunchRoute() {
    try {
      if (!window.PraxiNative) return;

      var route =
        typeof window.PraxiNative.getLaunchRoute === 'function'
          ? window.PraxiNative.getLaunchRoute()
          : null;
      var eventId =
        typeof window.PraxiNative.getLaunchEventId === 'function'
          ? window.PraxiNative.getLaunchEventId()
          : null;
      var action =
        typeof window.PraxiNative.getLaunchAction === 'function'
          ? window.PraxiNative.getLaunchAction()
          : null;

      if (!route && !eventId && !action) return;

      window.PraxiStore.ready().then(function () {
        if (route && typeof window.PraxiNav === 'function') {
          window.PraxiNav(route);
        }

        if (action === 'add-goal' && window.praxiAPI &&
            typeof window.praxiAPI.openDailyGoalsAdd === 'function') {
          window.praxiAPI.openDailyGoalsAdd();
        }

        if (eventId) {
          var event = window.PraxiPersonality &&
              typeof window.PraxiPersonality.resolve === 'function'
            ? window.PraxiPersonality.resolve(eventId)
            : { id: eventId, category: 'native', expression: 'normal' };

          window.PraxiLastLaunchEvent = event;
          try {
            document.dispatchEvent(new CustomEvent('praxi:event', {
              detail: event
            }));
          } catch (dispatchError) {
            /* Event consumers are optional. */
          }
        }
      });
    } catch (e) {
      /* native bridge optional */
    }
  }

  // The native host calls this when the app is already running and a
  // widget button (or notification) wants to switch pages.
  window.PraxiConsumeRoute = consumeLaunchRoute;

  // Keep the phone's reminder schedule in step with whatever the
  // settings currently say — even if the user never opens Settings.
  function pushRemindersToNative() {
    try {
      if (
        !window.PraxiNative ||
        typeof window.PraxiNative.scheduleReminders !== 'function'
      ) {
        return;
      }
      window.PraxiStore.ready().then(function () {
        var payload = {
          settings: window.PraxiStore.getSettings() || {},
          messages: window.PraxiStore.getMessages() || {},
          rhapsody: window.PraxiStore.getRhapsodyStatus
            ? window.PraxiStore.getRhapsodyStatus() : null
        };
        window.PraxiNative.scheduleReminders(
          JSON.stringify(payload)
        );
      });
    } catch (e) {
      /* native bridge optional */
    }
  }

  function setWidgetStatus(message) {
    var el = document.getElementById('add-widget-status');
    if (!el) return;
    if (message) {
      el.textContent = message;
      el.hidden = false;
    } else {
      el.textContent = '';
      el.hidden = true;
    }
  }

  function requestPinWidget(widgetType) {
    var type = widgetType || 'greetings';
    try {
      if (
        window.PraxiNative &&
        typeof window.PraxiNative.requestPinWidget === 'function'
      ) {
        var supported = window.PraxiNative.requestPinWidget(type);
        if (supported) {
          setWidgetStatus(
            'Confirm “Add to Home screen” in the dialog that just opened.'
          );
        } else {
          setWidgetStatus(
            'This launcher can’t add widgets automatically. Long-press your ' +
            'home screen, tap Widgets, then drag the widget you picked onto it.'
          );
        }
        return supported;
      }
    } catch (e) {
      /* native bridge optional */
    }
    setWidgetStatus(
      'Long-press your home screen, tap Widgets, then drag your chosen widget onto it.'
    );
    return false;
  }

  // Which widget type (companion message card vs. daily goals card) the
  // user wants. The native side owns the type for pinning; settings is
  // the fallback when the bridge is absent.
  function getWidgetTypePref() {
    try {
      if (window.PraxiNative && typeof window.PraxiNative.getWidgetType === 'function') {
        var t = window.PraxiNative.getWidgetType();
        return (t === 'daily' || t === 'streak' || t === 'quick') ? t : 'greetings';
      }
    } catch (e) { /* fall back to settings */ }
    var s = window.PraxiStore.getSettings ? window.PraxiStore.getSettings() : {};
    return (s.widgetType === 'daily' || s.widgetType === 'streak' || s.widgetType === 'quick') ? s.widgetType : 'greetings';
  }

  function applyWidgetTypeUI(type) {
    var buttons = document.querySelectorAll('.widget-type-option');
    Array.prototype.forEach.call(buttons, function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-widget-type') === type);
    });
    var greetingsPreview = document.getElementById('widgetPreview');
    var dailyPreview = document.getElementById('widgetPreviewDaily');
    var streakPreview = document.getElementById('widgetPreviewStreak');
    var quickPreview = document.getElementById('widgetPreviewQuick');
    if (greetingsPreview) greetingsPreview.classList.toggle('hidden', type !== 'greetings');
    if (dailyPreview) dailyPreview.classList.toggle('hidden', type !== 'daily');
    if (streakPreview) streakPreview.classList.toggle('hidden', type !== 'streak');
    if (quickPreview) quickPreview.classList.toggle('hidden', type !== 'quick');
    if (type === 'daily') renderDailyWidgetPreview();
    if (type === 'streak') renderStreakWidgetPreview();
  }

  // Live mirror of the Daily widget: goals progress + Rhapsody status.
  function renderDailyWidgetPreview() {
    var nextEl = document.getElementById('widget-preview-daily-next');
    var progressEl = document.getElementById('widget-preview-daily-goals');
    var dateEl = document.getElementById('widget-preview-daily-date');
    if (!nextEl && !progressEl && !dateEl) return;

    window.PraxiStore.ready().then(function () {
      var goals = window.PraxiStore.ensureCurrentDay();
      var list = goals && goals.today && Array.isArray(goals.today.goals)
        ? goals.today.goals : [];
      var done = list.filter(function (g) { return g && g.completed; }).length;
      var next = list.find(function (g) { return g && !g.completed; });
      if (nextEl) nextEl.textContent = list.length === 0
        ? 'Add a goal to get started'
        : (next ? next.title : 'All goals completed');
      if (progressEl) progressEl.textContent = list.length === 0
        ? 'No daily goal yet'
        : done + ' of ' + list.length + ' completed';
      if (dateEl) dateEl.textContent = formatShortDate(goals && goals.today ? goals.today.date : null);
    });
  }

  function renderStreakWidgetPreview() {
    var valueEl = document.getElementById('widget-preview-streak-value');
    var captionEl = document.getElementById('widget-preview-streak-caption');
    var statusEl = document.getElementById('widget-preview-streak-status');
    var marksEl = document.getElementById('widget-preview-streak-marks');
    if (!valueEl && !statusEl && !marksEl) return;
    window.PraxiStore.ready().then(function () {
      var status = window.PraxiStore.getRhapsodyStatus() || {};
      var streak = Number(status.streak) || 0;
      if (valueEl) valueEl.textContent = String(streak);
      if (captionEl) captionEl.textContent = streak === 1 ? 'day of consistency' : 'days of consistency';
      if (statusEl) statusEl.textContent = status.read
        ? "Today's Rhapsody completed ✓" : "Today's reading is waiting";
      if (marksEl) {
        var history = Array.isArray(status.history) ? status.history : [];
        var completed = new Set(history.map(function (entry) { return entry && entry.date; }).filter(Boolean));
        var today = new Date();
        var monday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
        monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
        var marks = [];
        for (var day = 0; day < 7; day++) {
          var date = new Date(monday);
          date.setDate(monday.getDate() + day);
          var key = date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0')
            + '-' + String(date.getDate()).padStart(2, '0');
          marks.push(completed.has(key) ? '✓' : '•');
        }
        marksEl.textContent = marks.join('  ');
      }
    });
  }

  function formatShortDate(iso) {
    if (!iso) return 'Today';
    try {
      var parts = String(iso).split('-');
      if (parts.length !== 3) return 'Today';
      var months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      var m = Number(parts[1]);
      if (m < 1 || m > 12) return 'Today';
      return months[m - 1] + ' ' + Number(parts[2]);
    } catch (e) {
      return 'Today';
    }
  }

  function initWidgetSection() {
    var cb = document.getElementById('settings-widgetEnabled');
    if (!cb) return;

    window.PraxiStore.ready().then(function () {
      var s = window.PraxiStore.getSettings() || {};
      cb.checked = !!s.widgetEnabled;
      pushWidgetFlag(cb.checked);

      // Prime the native widget snapshot (goals + rhapsody) so the
      // Daily widget has data even before the user changes anything.
      if (
        window.PraxiWidgetSync &&
        typeof window.PraxiWidgetSync.refresh === 'function'
      ) {
        try { window.PraxiWidgetSync.refresh(); } catch (e) { /* optional */ }
      }
    });

    // ---- widget type picker (Greetings / Streak / Daily) ----
    var pickerType = getWidgetTypePref();
    applyWidgetTypeUI(pickerType);

    var typeButtons = document.querySelectorAll('.widget-type-option');
    Array.prototype.forEach.call(typeButtons, function (btn) {
      btn.addEventListener('click', function () {
        var selectedType = btn.getAttribute('data-widget-type');
        var next = (selectedType === 'daily' || selectedType === 'streak' || selectedType === 'quick')
          ? selectedType : 'greetings';
        var prev = getWidgetTypePref();
        if (next === prev) return;

        try {
          if (window.PraxiNative && typeof window.PraxiNative.setWidgetType === 'function') {
            window.PraxiNative.setWidgetType(next);
          }
        } catch (e) { /* optional */ }

        try {
          if (window.PraxiStore && typeof window.PraxiStore.saveSettings === 'function') {
            window.PraxiStore.saveSettings({ widgetType: next });
          }
        } catch (e) { /* optional */ }

        applyWidgetTypeUI(next);

        // If the master toggle is on, offer to pin the newly chosen type.
        if (cb && cb.checked) {
          requestPinWidget(next);
        }
      });
    });

    cb.addEventListener('change', function () {
      window.PraxiStore.saveSettings({ widgetEnabled: cb.checked });
      pushWidgetFlag(cb.checked);

      // Turning the widget on is the natural moment to offer to pin
      // it, so the user actually gets it on the home screen.
      if (cb.checked) {
        requestPinWidget(getWidgetTypePref());
      } else {
        setWidgetStatus('');
      }
    });

    var addBtn = document.getElementById('add-widget-button');
    if (addBtn) {
      addBtn.addEventListener('click', function () {
        requestPinWidget(getWidgetTypePref());
      });
    }

    var shuffleBtn = document.getElementById('widget-preview-shuffle');
    if (shuffleBtn) {
      shuffleBtn.addEventListener('click', function () {
        refreshDynamic();
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
