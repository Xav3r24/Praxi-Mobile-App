(function () {
  'use strict';

  const tiers = [
    { id: 'bronze', label: 'Bronze' },
    { id: 'silver', label: 'Silver' },
    { id: 'gold', label: 'Gold' },
    { id: 'diamond', label: 'Diamond' },
    { id: 'legendary', label: 'Legendary' }
  ];

  const collections = [
    {
      id: 'excellence-in-action', name: 'Excellence in Action',
      description: 'Small steps, kept promises and goals brought to life.',
      icon: '🎯', preview: 'assets/achievements/badges/bronze/first-steps.png',
      tierPath: tier => `assets/achievements/badges/${tier}/first-steps.png`,
      achievements: [
        { name: 'First Steps', symbol: '✦', description: 'Your first completed goal. The beginning of a good habit.' },
        { name: 'Getting Things Done', symbol: '✓', description: 'Complete Daily Goals on three different days.' },
        { name: 'Building Momentum', symbol: '↻', description: 'Complete Daily Goals on five different days.' },
        { name: 'Steadfast', symbol: '🌳', description: 'Keep showing up for your goals across two weeks.' },
        { name: 'Action Taker', symbol: '◎', description: 'Complete every Daily Goal you set for a day.' }
      ]
    },
    {
      id: 'word-at-work', name: 'The Word at Work',
      description: 'A life shaped by the Word, one day and one reading at a time.',
      icon: '📖', preview: 'assets/achievements/collections/word-at-work/bronze.png',
      tierPath: tier => `assets/achievements/collections/word-at-work/${tier}.png`,
      achievements: [
        { name: 'First Encounter', symbol: '✧', description: 'Your first Rhapsody reading.' },
        { name: 'Daily Bread', symbol: '📖', description: 'Read on three different days within one week.' },
        { name: 'Word Seeker', symbol: '🔎', description: 'Read on five different days within ten days.' },
        { name: 'Rooted in the Word', symbol: '🌳', description: 'Read on fourteen different days within three weeks.' },
        { name: 'Word Driven', symbol: '🔥', description: 'Keep your reading going for seven days in a row.' },
        { name: 'Established in the Word', symbol: '📚', description: 'Read on ten different days within a fortnight.' },
        { name: 'Abounding in the Word', symbol: '🌟', description: 'Read on twenty different days within a month.' }
      ]
    },
    {
      id: 'mind-of-excellence', name: 'Mind of Excellence',
      description: 'Focus, learning, clarity and the joy of a sharper mind.',
      icon: '🧠', preview: '', tierPath: null, achievements: []
    },
    {
      id: 'life-of-devotion', name: 'Life of Devotion',
      description: 'A heart given to prayer, fellowship and time with God.',
      icon: '🙏', preview: 'assets/achievements/collections/life-of-devotion/bronze.png',
      tierPath: tier => `assets/achievements/collections/life-of-devotion/${tier}.png`,
      achievements: [
        { name: 'First Devotion', symbol: '🙏', description: 'Your first prayer session.' },
        { name: 'Quiet Moments', symbol: '🕯️', description: 'Pray on three different days within one week.' },
        { name: 'Prayerful Heart', symbol: '♡', description: 'Make room for prayer on five different days within ten days.' },
        { name: 'Faithful', symbol: '🌿', description: 'Keep up your devotional rhythm across fourteen days in a three-week period.' },
        { name: 'Devoted Soul', symbol: '🔥', description: 'Spend time in devotion seven days in a row.' },
        { name: 'Spirit of Fellowship', symbol: '✧', description: 'Take part in five qualifying fellowship activities.' },
        { name: 'Life of Devotion', symbol: '🕊️', description: 'Return to your devotional activities on twenty days within a month.' }
      ]
    },
    {
      id: 'digital-wisdom', name: 'Digital Wisdom',
      description: 'Make technology work for what matters most.',
      icon: '📱', preview: 'assets/achievements/collections/digital-wisdom/bronze.png',
      tierPath: tier => `assets/achievements/collections/digital-wisdom/${tier}.png`,
      achievements: [
        { name: 'Digital Awakening', symbol: '📱', description: 'Begin your digital wellbeing journey.' },
        { name: 'Time Keeper', symbol: '⌛', description: 'Complete three digital wellbeing check-ins within one week.' },
        { name: 'Mindful User', symbol: '◈', description: 'Complete five intentional digital wellbeing sessions.' },
        { name: 'Digital Balance', symbol: '⚖️', description: 'Meet your personal digital balance goal on seven days within a fortnight.' },
        { name: 'Focus Mode', symbol: '◎', description: 'Complete five qualifying focus sessions.' },
        { name: 'Digital Guardian', symbol: '🛡️', description: 'Complete ten digital responsibility activities.' },
        { name: 'Master of Balance', symbol: '🌐', description: 'Meet your personal digital wellbeing goals on twenty days within a month.' }
      ]
    },
    {
      id: 'victors-arena', name: "Victors' Arena",
      description: 'Every round played, every record challenged, every victory earned.',
      icon: '🏆', preview: 'assets/achievements/collections/victors-arena/bronze.png',
      tierPath: tier => `assets/achievements/collections/victors-arena/${tier}.png`,
      achievements: [
        { name: 'First Victory', symbol: '🏆', description: 'Win or complete your first qualifying game.' },
        { name: 'Game On', symbol: '🎮', description: 'Play three qualifying game rounds.' },
        { name: 'Rising Challenger', symbol: '↗', description: 'Beat your personal best in a qualifying game.' },
        { name: 'Sharpshooter', symbol: '🎯', description: 'Reach the accuracy target in five rounds.' },
        { name: 'Unstoppable', symbol: '🔥', description: 'Complete ten qualifying game rounds.' },
        { name: 'High Scorer', symbol: '★', description: 'Reach a qualifying score milestone.' },
        { name: 'Arena Champion', symbol: '⚔️', description: 'Win five qualifying rounds or reach a game mastery milestone.' }
      ]
    },
    {
      id: 'distinctions-of-honour', name: 'Distinctions of Honour',
      description: 'Special moments and rare achievements worth celebrating.',
      icon: '🌟', preview: '', tierPath: null, achievements: []
    }
  ];

  let selectedTierId = 'bronze';
  let selectedBadgeKey = null;

  const badgeArtKeys = {
    'First Steps': 'first-steps',
    'Getting Things Done': 'getting-things-done',
    'Building Momentum': 'building-momentum',
    'Steadfast': 'growth-tree-symbol',
    'Action Taker': 'circular-arrows-symbol',
    'First Encounter': 'book-symbol',
    'Daily Bread': 'book-symbol',
    'Word Seeker': 'book-symbol',
    'Rooted in the Word': 'growth-tree-symbol',
    'Word Driven': 'flame-symbol',
    'Established in the Word': 'book-symbol',
    'Abounding in the Word': 'book-symbol',
    'First Devotion': 'torch-symbol',
    'Quiet Moments': 'torch-symbol',
    'Prayerful Heart': 'flame-symbol',
    'Faithful': 'growth-tree-symbol',
    'Devoted Soul': 'torch-symbol',
    'Spirit of Fellowship': 'circular-arrows-symbol',
    'Life of Devotion': 'torch-symbol'
  };

  function escapeHTML(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, char => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[char]);
  }

  function badgeEntries() {
    return collections.flatMap(collection => (collection.achievements || []).map(achievement => ({
      collectionId: collection.id,
      name: achievement.name,
      symbol: achievement.symbol || '✦',
      description: achievement.description || 'Complete the challenge to earn this achievement.'
    })));
  }

  function badgeKey(entry) {
    return entry.collectionId + ':' + entry.name;
  }

  function badgeArtPath(tierId, entry) {
    const artKey = badgeArtKeys[entry.name];
    return artKey
      ? 'assets/achievements/badges/' + tierId + '/' + artKey + '.png'
      : '';
  }

  function tierShieldPath(tierId) {
    return 'assets/achievements/progression/progression-' + tierId + '.png';
  }

  function isBadgeEarned(entry, tierId, unlocked) {
    return tierId === 'bronze' && unlocked.has(badgeKey(entry));
  }

  function renderTierSelector() {
    const selector = document.getElementById('achievement-tier-selector');
    if (!selector) return;

    selector.innerHTML = tiers.map(tier => `
      <button class="achievement-tier-option ${selectedTierId === tier.id ? 'is-active' : ''}"
        type="button" data-tier-id="${tier.id}" aria-pressed="${selectedTierId === tier.id ? 'true' : 'false'}">
        <span class="achievement-tier-shield">
          <img src="${tierShieldPath(tier.id)}" alt="" loading="lazy"
            onerror="this.hidden=true;this.nextElementSibling.hidden=false;">
          <span class="achievement-tier-shield-fallback" hidden aria-hidden="true">⬟</span>
        </span>
        <span class="achievement-tier-option-label">${tier.label}</span>
      </button>`).join('');

    selector.querySelectorAll('[data-tier-id]').forEach(button => {
      button.addEventListener('click', () => {
        const nextTier = button.dataset.tierId;
        if (!tiers.some(tier => tier.id === nextTier)) return;
        selectedTierId = nextTier;
        selectedBadgeKey = null;
        render();
      });
    });
  }

  function renderTierProgress(entries, unlocked) {
    const panel = document.getElementById('achievement-tier-progress');
    if (!panel) return;
    const tier = tiers.find(item => item.id === selectedTierId) || tiers[0];
    const tierIndex = tiers.findIndex(item => item.id === tier.id);
    const earned = entries.filter(entry => isBadgeEarned(entry, tier.id, unlocked)).length;
    const total = entries.length;
    const percentage = total ? Math.round((earned / total) * 100) : 0;

    panel.innerHTML = `
      <div class="achievement-progress-shield">
        <img src="${tierShieldPath(tier.id)}" alt="${tier.label} shield" loading="lazy">
      </div>
      <div class="achievement-progress-copy">
        <div class="achievement-progress-topline">
          <div><span class="achievement-progress-kicker">CURRENT TIER</span><h2>${tier.label}</h2></div>
          <strong class="achievement-level">Level ${tierIndex + 1}</strong>
        </div>
        <div class="achievement-progress-track" role="progressbar"
          aria-label="${tier.label} achievement progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percentage}">
          <span style="width:${percentage}%"></span>
        </div>
        <div class="achievement-progress-meta"><span>${earned} of ${total} badges earned</span><strong>${percentage}%</strong></div>
      </div>`;
  }

  function renderBadgeDetail(entry, tierId, earned) {
    const detail = document.getElementById('achievement-badge-detail');
    if (!detail || !entry) return;
    const tier = tiers.find(item => item.id === tierId) || tiers[0];
    const art = badgeArtPath(tierId, entry);
    detail.innerHTML = `
      <div class="achievement-badge-detail-art">
        ${art
          ? `<img src="${art}" alt="" onerror="this.hidden=true;this.nextElementSibling.hidden=false;"><span hidden>${escapeHTML(entry.symbol)}</span>`
          : `<span>${escapeHTML(entry.symbol)}</span>`}
      </div>
      <div class="achievement-badge-detail-copy">
        <div class="achievement-badge-detail-topline">
          <span class="section-kicker">${tier.label.toUpperCase()} ACHIEVEMENT</span>
          <button class="achievement-badge-detail-close" type="button" aria-label="Close badge details">×</button>
        </div>
        <h3>${escapeHTML(entry.name)}</h3>
        <div class="achievement-challenge-label">HOW TO EARN</div>
        <p>${escapeHTML(entry.description)}</p>
        <span class="achievement-badge-state ${earned ? 'is-earned' : 'is-locked'}">
          <span aria-hidden="true">${earned ? '✓' : '⌑'}</span>${earned ? 'Earned' : 'Challenge not yet completed'}
        </span>
      </div>`;
    detail.hidden = false;
    const close = detail.querySelector('.achievement-badge-detail-close');
    if (close) close.addEventListener('click', () => {
      detail.hidden = true;
      detail.innerHTML = '';
      selectedBadgeKey = null;
      document.querySelectorAll('.achievement-badge-card').forEach(button => button.setAttribute('aria-pressed', 'false'));
    });
  }

  function renderBadgeGrid(entries, unlocked) {
    const grid = document.getElementById('achievement-badge-grid');
    const heading = document.getElementById('achievement-tier-heading');
    const count = document.getElementById('achievement-badge-count');
    const detail = document.getElementById('achievement-badge-detail');
    if (!grid) return;

    const tier = tiers.find(item => item.id === selectedTierId) || tiers[0];
    if (heading) heading.textContent = tier.label + ' badges';
    if (count) count.textContent = entries.length + (entries.length === 1 ? ' badge' : ' badges');
    if (detail) { detail.hidden = true; detail.innerHTML = ''; }

    grid.innerHTML = entries.map((entry, index) => {
      const earned = isBadgeEarned(entry, tier.id, unlocked);
      const art = badgeArtPath(tier.id, entry);
      return `
        <button class="achievement-badge-card ${earned ? 'is-earned' : 'is-locked'}" type="button"
          data-badge-index="${index}" aria-pressed="false">
          <span class="achievement-badge-art">
            ${art
              ? `<img src="${art}" alt="" loading="lazy" onerror="this.hidden=true;this.nextElementSibling.hidden=false;"><span class="achievement-badge-symbol" hidden>${escapeHTML(entry.symbol)}</span>`
              : `<span class="achievement-badge-symbol">${escapeHTML(entry.symbol)}</span>`}
            <span class="achievement-badge-status" aria-hidden="true">${earned ? '✓' : '⌑'}</span>
          </span>
          <strong>${escapeHTML(entry.name)}</strong>
        </button>`;
    }).join('');

    grid.querySelectorAll('[data-badge-index]').forEach(button => {
      button.addEventListener('click', () => {
        const entry = entries[Number(button.dataset.badgeIndex)];
        if (!entry) return;
        selectedBadgeKey = badgeKey(entry);
        grid.querySelectorAll('.achievement-badge-card').forEach(item => item.setAttribute('aria-pressed', 'false'));
        button.setAttribute('aria-pressed', 'true');
        renderBadgeDetail(entry, tier.id, isBadgeEarned(entry, tier.id, unlocked));
      });
    });
  }

  function render() {
    const entries = badgeEntries();
    const state = readUnlockState();
    const unlocked = new Set(state.unlocked);
    renderTierSelector();
    renderTierProgress(entries, unlocked);
    renderBadgeGrid(entries, unlocked);
  }

  function showCelebration(data) {
    const overlay = document.getElementById('achievement-celebration');
    if (!overlay || !data) return false;
    const tierId = tiers.some(tier => tier.id === String(data.tier || '').toLowerCase())
      ? String(data.tier).toLowerCase() : 'bronze';
    const tier = tiers.find(item => item.id === tierId);
    const collection = collections.find(item => item.id === data.collectionId);
    const medallion = document.getElementById('achievement-celebration-medallion');
    const title = document.getElementById('achievement-celebration-title');
    const name = document.getElementById('achievement-celebration-name');
    const description = document.getElementById('achievement-celebration-description');
    const tierLabel = document.getElementById('achievement-celebration-tier');
    const fallbackMedallion = 'assets/achievements/progression/progression-' + tierId + '.png';
    const imagePath = typeof data.medallionSrc === 'string' && data.medallionSrc.startsWith('assets/')
      ? data.medallionSrc
      : (collection && collection.tierPath ? collection.tierPath(tierId) : fallbackMedallion);

    if (title) title.textContent = data.headline || 'You did it!';
    if (name) name.textContent = data.achievementName || 'A new achievement';
    if (description) description.textContent = data.description || 'A new milestone is yours.';
    if (tierLabel) tierLabel.textContent = tier.label.toUpperCase() +
      (collection ? ' · ' + collection.name.toUpperCase() : ' · NEW DISTINCTION');
    if (medallion) {
      medallion.onerror = () => {
        medallion.onerror = null;
        medallion.src = fallbackMedallion;
      };
      medallion.src = imagePath;
      medallion.alt = tier.label + ' achievement medallion';
    }

    overlay.classList.remove('hidden');
    overlay.classList.add('is-visible');
    overlay.setAttribute('aria-hidden', 'false');
    document.body.classList.add('achievement-celebration-open');
    const continueButton = overlay.querySelector('.achievement-celebration-continue');
    window.setTimeout(() => { if (continueButton) continueButton.focus(); }, 80);
    return true;
  }

  function closeCelebration() {
    const overlay = document.getElementById('achievement-celebration');
    if (!overlay || overlay.classList.contains('hidden')) return;
    overlay.classList.remove('is-visible');
    overlay.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('achievement-celebration-open');
    window.setTimeout(() => overlay.classList.add('hidden'), 260);
    completeCurrentCelebration();
  }

  function bindCelebrationControls() {
    const overlay = document.getElementById('achievement-celebration');
    if (!overlay || overlay.dataset.bound === 'true') return;
    overlay.dataset.bound = 'true';
    overlay.querySelectorAll('[data-achievement-dismiss]').forEach(button => {
      button.addEventListener('click', closeCelebration);
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') closeCelebration();
    });
  }


  // Persistent, idempotent achievement awards. Only criteria backed by
  // saved Daily Goals and Rhapsody history are evaluated here.
  const UNLOCK_KEY = 'praxi.achievementUnlocks';
  let celebrationQueue = [];
  let queueShowing = false;

  function readUnlockState() {
    try {
      const value = JSON.parse(localStorage.getItem(UNLOCK_KEY) || '{}');
      return {
        unlocked: Array.isArray(value.unlocked) ? value.unlocked : [],
        pending: Array.isArray(value.pending) ? value.pending : []
      };
    } catch (error) {
      return { unlocked: [], pending: [] };
    }
  }

  function writeUnlockState(state) {
    try { localStorage.setItem(UNLOCK_KEY, JSON.stringify(state)); } catch (error) {
      console.warn('[achievements] Could not save achievement state', error);
    }
  }

  function dateKey(date) {
    return String(date || '').slice(0, 10);
  }

  function dayDistance(from, to) {
    const a = new Date(from + 'T12:00:00');
    const b = new Date(to + 'T12:00:00');
    return Math.round((b - a) / 86400000);
  }

  function getAchievementEvidence() {
    const store = window.PraxiStore;
    if (!store) return null;
    const goals = store.ensureCurrentDay ? store.ensureCurrentDay() : store.getGoals();
    const goalDays = [];
    const history = Array.isArray(goals.history) ? goals.history : [];
    history.forEach(day => {
      if (day && day.date && Array.isArray(day.goals)) {
        goalDays.push({ date: dateKey(day.date), goals: day.goals });
      }
    });
    if (goals.today && goals.today.date && Array.isArray(goals.today.goals)) {
      goalDays.push({ date: dateKey(goals.today.date), goals: goals.today.goals });
    }
    const rhapsody = store.getRhapsodyStatus ? store.getRhapsodyStatus() : { history: [] };
    const readingDates = Array.from(new Set((rhapsody.history || [])
      .map(item => dateKey(item && item.date)).filter(Boolean))).sort();
    const completedGoalDates = Array.from(new Set(goalDays
      .filter(day => day.goals.some(goal => goal && goal.completed))
      .map(day => day.date))).sort();
    const fullyCompletedGoalDates = Array.from(new Set(goalDays
      .filter(day => day.goals.length > 0 && day.goals.every(goal => goal && goal.completed))
      .map(day => day.date))).sort();
    const hasCompletedGoal = goalDays.some(day => day.goals.some(goal => goal && goal.completed));
    return { readingDates, completedGoalDates, fullyCompletedGoalDates, hasCompletedGoal };
  }

  function countWithin(dates, days) {
    const today = new Date().toLocaleDateString('en-CA');
    return dates.filter(date => {
      const distance = dayDistance(date, today);
      return distance >= 0 && distance < days;
    }).length;
  }

  function hasReadingStreak(dates, length) {
    const set = new Set(dates);
    const today = new Date();
    const todayKey = today.toLocaleDateString('en-CA');
    const start = set.has(todayKey) ? today : new Date(today.getTime() - 86400000);
    for (let offset = 0; offset < length; offset++) {
      const day = new Date(start);
      day.setDate(start.getDate() - offset);
      if (!set.has(day.toLocaleDateString('en-CA'))) return false;
    }
    return true;
  }

  function achievementDefinitions(evidence) {
    const completedDays = evidence.completedGoalDates;
    const recentGoalDates = evidence.completedGoalDates.filter(date => {
      const distance = dayDistance(date, new Date().toLocaleDateString('en-CA'));
      return distance >= 0 && distance < 14;
    });
    const activeGoalWeeks = new Set(recentGoalDates.map(date => {
      const d = new Date(date + 'T12:00:00');
      const weekStart = new Date(d);
      weekStart.setDate(d.getDate() - ((d.getDay() + 6) % 7));
      return weekStart.toLocaleDateString('en-CA');
    }));
    return [
      { collectionId: 'excellence-in-action', name: 'First Steps', earned: evidence.hasCompletedGoal },
      { collectionId: 'excellence-in-action', name: 'Getting Things Done', earned: completedDays.length >= 3 },
      { collectionId: 'excellence-in-action', name: 'Building Momentum', earned: completedDays.length >= 5 },
      { collectionId: 'excellence-in-action', name: 'Steadfast', earned: activeGoalWeeks.size >= 2 },
      { collectionId: 'excellence-in-action', name: 'Action Taker', earned: evidence.fullyCompletedGoalDates.includes(new Date().toLocaleDateString('en-CA')) },
      { collectionId: 'word-at-work', name: 'First Encounter', earned: evidence.readingDates.length >= 1 },
      { collectionId: 'word-at-work', name: 'Daily Bread', earned: countWithin(evidence.readingDates, 7) >= 3 },
      { collectionId: 'word-at-work', name: 'Word Seeker', earned: countWithin(evidence.readingDates, 10) >= 5 },
      { collectionId: 'word-at-work', name: 'Rooted in the Word', earned: countWithin(evidence.readingDates, 21) >= 14 },
      { collectionId: 'word-at-work', name: 'Word Driven', earned: hasReadingStreak(evidence.readingDates, 7) },
      { collectionId: 'word-at-work', name: 'Established in the Word', earned: countWithin(evidence.readingDates, 14) >= 10 },
      { collectionId: 'word-at-work', name: 'Abounding in the Word', earned: countWithin(evidence.readingDates, 30) >= 20 }
    ];
  }

  function presentNextCelebration() {
    if (queueShowing || !celebrationQueue.length) return;
    const event = celebrationQueue[0];
    queueShowing = showCelebration(event);
  }

  function completeCurrentCelebration() {
    const state = readUnlockState();
    const current = celebrationQueue.shift();
    if (current) {
      state.pending = state.pending.filter(item => item.id !== current.id);
      writeUnlockState(state);
    }
    queueShowing = false;
    window.setTimeout(presentNextCelebration, 320);
  }

  function evaluateUnlocks() {
    const evidence = getAchievementEvidence();
    if (!evidence) return [];
    const state = readUnlockState();
    const newlyEarned = [];
    achievementDefinitions(evidence).forEach(definition => {
      if (!definition.earned) return;
      const collection = collections.find(item => item.id === definition.collectionId);
      const achievement = collection && collection.achievements.find(item => item.name === definition.name);
      if (!achievement) return;
      const key = definition.collectionId + ':' + definition.name;
      if (state.unlocked.includes(key)) return;
      const event = {
        id: key,
        headline: 'Achievement unlocked!',
        achievementName: achievement.name,
        description: achievement.description,
        tier: 'bronze',
        collectionId: definition.collectionId,
        medallionSrc: collection.tierPath ? collection.tierPath('bronze') : ''
      };
      state.unlocked.push(key);
      state.pending.push(event);
      newlyEarned.push(event);
    });
    if (newlyEarned.length) {
      writeUnlockState(state);
      celebrationQueue = celebrationQueue.concat(newlyEarned);
      newlyEarned.forEach(event => {
        try {
          if (window.PraxiNative && typeof window.PraxiNative.postAchievementUnlock === 'function') {
            window.PraxiNative.postAchievementUnlock(JSON.stringify(event));
          }
        } catch (error) {
          console.warn('[achievements] Native unlock notification failed', error);
        }
      });
      presentNextCelebration();
    }
    return newlyEarned;
  }

  function restorePendingCelebrations() {
    const state = readUnlockState();
    celebrationQueue = state.pending.slice();
    presentNextCelebration();
  }

  document.addEventListener('DOMContentLoaded', restorePendingCelebrations);

  window.PraxiAchievements = {
    celebrate(data) {
      bindCelebrationControls();
      return showCelebration(data);
    },
    dismissCelebration() { closeCelebration(); },
    evaluateUnlocks: evaluateUnlocks,
    render() {
      bindCelebrationControls();
      renderCards();
      renderDetail();
    }
  };
})();
