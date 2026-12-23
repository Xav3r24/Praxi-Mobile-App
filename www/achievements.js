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

  let selectedId = null;

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, char => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[char]);
  }

  function renderCards() {
    const grid = document.getElementById('achievement-collections');
    if (!grid) return;

    grid.innerHTML = collections.map(collection => {
      const art = collection.preview
        ? `<img src="${collection.preview}" alt="" loading="lazy" onerror="this.parentElement.innerHTML='<span>${collection.icon}</span>'">`
        : `<span aria-hidden="true">${collection.icon}</span>`;
      return `
        <button class="achievement-collection-card" type="button" data-collection="${collection.id}" aria-pressed="${selectedId === collection.id ? 'true' : 'false'}">
          <span class="achievement-card-top">
            <span class="achievement-card-art">${art}</span>
            <span class="achievement-card-arrow" aria-hidden="true">↗</span>
          </span>
          <strong class="achievement-card-title">${escapeHTML(collection.name)}</strong>
          <span class="achievement-card-description">${escapeHTML(collection.description)}</span>
          <span class="achievement-card-tierline" aria-label="Five achievement tiers"><span></span><span></span><span></span><span></span><span></span></span>
        </button>`;
    }).join('');

    grid.querySelectorAll('[data-collection]').forEach(button => {
      button.addEventListener('click', () => {
        selectedId = button.dataset.collection;
        renderCards();
        renderDetail();
      });
    });
  }

  function renderDetail() {
    const detail = document.getElementById('achievement-detail');
    if (!detail) return;
    const collection = collections.find(item => item.id === selectedId);

    if (!collection) {
      detail.innerHTML = '<div class="achievement-detail-empty"><span aria-hidden="true">✦</span><div><strong>Pick a collection</strong><p>There is more to discover inside each one.</p></div></div>';
      return;
    }

    const tierItems = tiers.map(tier => {
      const src = collection.tierPath ? collection.tierPath(tier.id) : '';
      const art = src
        ? `<img src="${src}" alt="${tier.label} medallion" loading="lazy" onerror="this.outerHTML='<span class=&quot;tier-placeholder&quot; aria-hidden=&quot;true&quot;>✦</span>'">`
        : '<span class="tier-placeholder" aria-hidden="true">✦</span>';
      return `<div class="achievement-tier-item">${art}<strong>${tier.label}</strong></div>`;
    }).join('');

    const achievementItems = collection.achievements.length
      ? collection.achievements.map((achievement, index) => `
          <button class="achievement-entry" type="button" data-achievement-index="${index}" aria-expanded="false">
            <span class="achievement-entry-symbol" aria-hidden="true">${achievement.symbol}</span>
            <span class="achievement-entry-copy">
              <strong>${escapeHTML(achievement.name)}</strong>
              <span>${escapeHTML(achievement.description)}</span>
            </span>
            <span class="achievement-entry-lock" aria-hidden="true">⌑</span>
            <span class="achievement-entry-number">${String(index + 1).padStart(2, '0')}</span>
          </button>`).join('')
      : '<div class="achievement-coming-soon"><span aria-hidden="true">✧</span><div><strong>This collection is taking shape.</strong><p>Its achievements will appear here as the collection is developed.</p></div></div>';

    detail.innerHTML = `
      <div class="achievement-detail-header">
        <div>
          <span class="achievement-detail-eyebrow">THE COLLECTION</span>
          <h3>${escapeHTML(collection.name)}</h3>
          <p>${escapeHTML(collection.description)}</p>
        </div>
        <button class="achievement-detail-close" type="button" aria-label="Close collection">×</button>
      </div>
      <div class="achievement-tier-heading"><strong>Collection tiers</strong><span>Five stages</span></div>
      <div class="achievement-tier-grid">${tierItems}</div>
      <div class="achievement-list-heading"><div><span class="achievement-detail-eyebrow">THE BADGES</span><h4>Achievements in this collection</h4></div><span>${collection.achievements.length ? collection.achievements.length + ' badges' : 'In progress'}</span></div>
      <div class="achievement-entries">${achievementItems}</div><div class="achievement-entry-detail" id="achievement-entry-detail" hidden></div>`;

    detail.querySelectorAll('[data-achievement-index]').forEach(button => {
      button.addEventListener('click', () => {
        const index = Number(button.dataset.achievementIndex);
        const achievement = collection.achievements[index];
        const panel = detail.querySelector('#achievement-entry-detail');
        if (!achievement || !panel) return;

        const isOpen = button.getAttribute('aria-expanded') === 'true';
        detail.querySelectorAll('[data-achievement-index]').forEach(item => {
          item.setAttribute('aria-expanded', 'false');
        });
        if (isOpen) {
          panel.hidden = true;
          panel.innerHTML = '';
          return;
        }

        button.setAttribute('aria-expanded', 'true');
        panel.innerHTML = `
          <div class="achievement-entry-detail-art" aria-hidden="true">${achievement.symbol}</div>
          <div class="achievement-entry-detail-copy">
            <span class="achievement-detail-eyebrow">BRONZE ACHIEVEMENT · ${String(index + 1).padStart(2, '0')}</span>
            <h5>${escapeHTML(achievement.name)}</h5>
            <p>${escapeHTML(achievement.description)}</p>
            <div class="achievement-entry-condition"><span>AWARD CONDITION</span><strong>${escapeHTML(achievement.description)}</strong></div>
            <span class="achievement-entry-state"><span aria-hidden="true">⌑</span> Not yet unlocked</span>
          </div>`;
        panel.hidden = false;
        panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    });

    const closeButton = detail.querySelector('.achievement-detail-close');
    if (closeButton) {
      closeButton.addEventListener('click', () => {
        selectedId = null;
        renderCards();
        renderDetail();
      });
    }
    detail.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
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
