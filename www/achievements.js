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
      icon: '🎯',
      achievements: [
        { name: 'First Steps', artKey: 'first-steps', symbol: '✦', description: 'Your first completed goal. The beginning of a good habit.' },
        { name: 'Getting Things Done', artKey: 'getting-things-done', symbol: '✦', description: 'Complete Daily Goals on three different days.' },
        { name: 'Building Momentum', artKey: 'building-momentum', symbol: '✦', description: 'Complete Daily Goals on five different days.' },
        { name: 'Steadfast', symbol: '🌳', description: 'Keep showing up for your goals across two weeks.' },
        { name: 'Action Taker', artKey: 'action-taker', symbol: '✦', description: 'Complete every Daily Goal you set for a day.' }
      ]
    },
    {
      id: 'word-at-work', name: 'The Word at Work',
      description: 'A life shaped by the Word, one day and one reading at a time.',
      icon: '📖',
      achievements: [
        { name: 'First Encounter', symbol: '✧', description: 'Your first Rhapsody reading.' },
        { name: 'Daily Bread', symbol: '📖', description: 'Read on three different days within one week.' },
        { name: 'Word Seeker', symbol: '🔎', description: 'Read on five different days within ten days.' },
        { name: 'Rooted in the Word', artKey: 'rooted-in-the-word', symbol: '✦', description: 'Read on fourteen different days within three weeks.' },
        { name: 'Word Driven', symbol: '🔥', description: 'Keep your reading going for seven days in a row.' },
        { name: 'Established in the Word', symbol: '📚', description: 'Read on ten different days within a fortnight.' },
        { name: 'Abounding in the Word', symbol: '🌟', description: 'Read on twenty different days within a month.' }
      ]
    },
    {
      id: 'mind-of-excellence', name: 'Mind of Excellence',
      description: 'Focus, learning, clarity and the joy of a sharper mind.',
      icon: '🧠',
      achievements: [
        { name: 'Curious Mind', artKey: 'curious-mind', symbol: '✦', description: 'Explore, learn and discover something new.' },
        { name: 'Deep Thinker', artKey: 'deep-thinker', symbol: '✦', description: 'Make time for thoughtful reflection and focused thinking.' },
        { name: 'Pattern Finder', artKey: 'pattern-finder', symbol: '✦', description: 'Recognise patterns and make connections through focused problem-solving.' }
      ]
    },
    {
      id: 'life-of-devotion', name: 'Life of Devotion',
      description: 'A heart given to prayer, fellowship and time with God.',
      icon: '🙏',
      achievements: [
        { name: 'First Devotion', artKey: 'first-devotion', symbol: '✦', description: 'Your first prayer session.' },
        { name: 'Quiet Moments', artKey: 'quiet-moments', symbol: '✦', description: 'Pray on three different days within one week.' },
        { name: 'Prayerful Heart', symbol: '♡', description: 'Make room for prayer on five different days within ten days.' },
        { name: 'Faithful', artKey: 'faithful', symbol: '✦', description: 'Keep up your devotional rhythm across fourteen days in a three-week period.' },
        { name: 'Devoted Soul', symbol: '🔥', description: 'Spend time in devotion seven days in a row.' },
        { name: 'Spirit of Fellowship', artKey: 'spirit-of-fellowship', symbol: '✦', description: 'Take part in five qualifying fellowship activities.' },
        { name: 'Life of Devotion', symbol: '🕊️', description: 'Return to your devotional activities on twenty days within a month.' }
      ]
    },
    {
      id: 'digital-wisdom', name: 'Digital Wisdom',
      description: 'Make technology work for what matters most.',
      icon: '📱',
      achievements: [
        { name: 'Digital Awakening', artKey: 'digital-awakening', symbol: '✦', description: 'Begin your digital wellbeing journey.' },
        { name: 'Time Keeper', symbol: '⌛', description: 'Complete three digital wellbeing check-ins within one week.' },
        { name: 'Mindful User', symbol: '◈', description: 'Complete five intentional digital wellbeing sessions.' },
        { name: 'Digital Balance', artKey: 'digital-balance', symbol: '✦', description: 'Meet your personal digital balance goal on seven days within a fortnight.' },
        { name: 'Focus Mode', symbol: '◎', description: 'Complete five qualifying focus sessions.' },
        { name: 'Digital Guardian', symbol: '🛡️', description: 'Complete ten digital responsibility activities.' },
        { name: 'Master of Balance', symbol: '🌐', description: 'Meet your personal digital wellbeing goals on twenty days within a month.' }
      ]
    },
    {
      id: 'victors-arena', name: "Victors' Arena",
      description: 'Every round played, every record challenged, every victory earned.',
      icon: '🏆',
      achievements: [
        { name: 'First Victory', artKey: 'first-victory', symbol: '✦', description: 'Win or complete your first qualifying game.' },
        { name: 'Game On', symbol: '🎮', description: 'Play three qualifying game rounds.' },
        { name: 'Rising Challenger', artKey: 'rising-challenger', symbol: '✦', description: 'Beat your personal best in a qualifying game.' },
        { name: 'Sharpshooter', symbol: '🎯', description: 'Reach the accuracy target in five rounds.' },
        { name: 'Unstoppable', symbol: '🔥', description: 'Complete ten qualifying game rounds.' },
        { name: 'High Scorer', symbol: '★', description: 'Reach a qualifying score milestone.' },
        { name: 'Arena Champion', artKey: 'arena-champion', symbol: '✦', description: 'Win five qualifying rounds or reach a game mastery milestone.' }
      ]
    },
    {
      id: 'distinctions-of-honour', name: 'Distinctions of Honour',
      description: 'Special moments and rare achievements worth celebrating.',
      icon: '🌟', achievements: []
    }
  ];

  let selectedTierId = 'bronze';
  let selectedBadgeKey = null;


  function escapeHTML(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, char => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[char]);
  }

  function badgeEntries() {
    return collections.flatMap(collection => (collection.achievements || []).map(achievement => ({
      collectionId: collection.id,
      collectionName: collection.name,
      collectionDescription: collection.description,
      collectionIcon: collection.icon || '✦',
      name: achievement.name,
      artKey: achievement.artKey || '',
      description: achievement.description || 'Complete the challenge to earn this achievement.'
    })));
  }

  function badgeKey(entry) {
    return entry.collectionId + ':' + entry.name;
  }

  const SPECIAL_BADGE_ART = {
    'First Encounter': {
      bronze: 'assets/achievements/badges/First Encounter bronze.png',
      silver: 'assets/achievements/badges/First Encounter silver.png',
      gold: 'assets/achievements/badges/First encounter gold.png',
      diamond: 'assets/achievements/badges/first encounter diamond.png',
      legendary: 'assets/achievements/badges/first encounter legendary.png'
    },
    'Word Driven': {
      bronze: 'assets/achievements/badges/word driven bronze.png',
      silver: 'assets/achievements/badges/word driven silver.png',
      gold: 'assets/achievements/badges/word driven gold.png',
      diamond: 'assets/achievements/badges/word driven diamond.png',
      legendary: 'assets/achievements/badges/word driven Legendary .png'
    },
    'Devoted Soul': {
      bronze: 'assets/achievements/badges/devoted soul bronze.png',
      silver: 'assets/achievements/badges/devoted soul silver.png',
      gold: 'assets/achievements/badges/devoted soul gold.png',
      diamond: 'assets/achievements/badges/devoted soul diamond.png'
    },
    'Time Keeper': {
      bronze: 'assets/achievements/badges/InShot_20261223_140529579.png',
      silver: 'assets/achievements/badges/InShot_20261223_140529579.png',
      gold: 'assets/achievements/badges/InShot_20261223_140529579.png',
      diamond: 'assets/achievements/badges/InShot_20261223_140529579.png',
      legendary: 'assets/achievements/badges/InShot_20261223_140529579.png'
    }
  };

  function badgeArtPath(tierId, entry) {
    const special = entry && SPECIAL_BADGE_ART[entry.name];
    if (special && special[tierId]) return special[tierId];
    const artKey = entry && entry.artKey;
    return artKey
      ? 'assets/achievements/badges/' + tierId + '/' + artKey + '.png'
      : '';
  }

  function tierShieldPath(tierId) {
    return 'assets/achievements/progression/progression-' + tierId + '.png';
  }

  // Android optimizes achievement PNGs to WebP. Retry the optimized format
  // when the original PNG path is unavailable in the packaged application.
  function installPngWebpFallbacks(container) {
    if (!container) return;
    container.querySelectorAll('img[data-png-webp-fallback]').forEach(image => {
      if (image.dataset.formatFallbackBound === 'true') return;
      image.dataset.formatFallbackBound = 'true';
      image.addEventListener('error', () => {
        if (image.dataset.webpAttempted !== 'true') {
          image.dataset.webpAttempted = 'true';
          image.src = image.src.replace(/\.png$/i, '.webp');
          return;
        }
        image.hidden = true;
        const fallback = image.nextElementSibling;
        if (fallback && fallback.hasAttribute('data-image-fallback')) fallback.hidden = false;
      });
    });
  }

  function setPngWebpImageSource(image, source, fallbackSource) {
    if (!image) return;
    let activeSource = source;
    let webpAttempted = false;
    let fallbackUsed = false;
    image.onerror = () => {
      if (!webpAttempted) {
        webpAttempted = true;
        image.src = activeSource.replace(/\.png$/i, '.webp');
        return;
      }
      if (fallbackSource && activeSource !== fallbackSource && !fallbackUsed) {
        activeSource = fallbackSource;
        fallbackUsed = true;
        webpAttempted = false;
        image.src = activeSource;
        return;
      }
      image.hidden = true;
    };
    image.hidden = false;
    image.src = source;
  }

  function isBadgeEarned(entry, tierId, unlocked) {
    return tierId === 'bronze' && unlocked.has(badgeKey(entry));
  }

  function updateTierSelectorState() {
    const selector = document.getElementById('achievement-tier-selector');
    if (!selector) return;
    selector.querySelectorAll('[data-tier-id]').forEach(button => {
      const active = button.dataset.tierId === selectedTierId;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function renderTierContentWithTransition() {
    const progress = document.getElementById('achievement-tier-progress');
    const grid = document.getElementById('achievement-badge-grid');
    [progress, grid].forEach(panel => {
      if (panel) {
        panel.classList.add('is-switching');
        void panel.offsetWidth;
      }
    });
    const entries = badgeEntries();
    const unlocked = new Set(readUnlockState().unlocked);
    renderTierProgress(entries, unlocked);
    renderBadgeGrid(entries, unlocked);
    requestAnimationFrame(() => {
      [progress, grid].forEach(panel => {
        if (panel) panel.classList.remove('is-switching');
      });
    });
  }

  function renderTierSelector() {
    const selector = document.getElementById('achievement-tier-selector');
    if (!selector) return;

    const existingButtons = selector.querySelectorAll('[data-tier-id]');
    if (existingButtons.length === tiers.length) {
      existingButtons.forEach(button => {
        const active = button.dataset.tierId === selectedTierId;
        button.classList.toggle('is-active', active);
        button.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      return;
    }

    selector.innerHTML = tiers.map(tier => `
      <button class="achievement-tier-option ${selectedTierId === tier.id ? 'is-active' : ''}"
        type="button" data-tier-id="${tier.id}" aria-pressed="${selectedTierId === tier.id ? 'true' : 'false'}">
        <span class="achievement-tier-shield">
          <img src="${tierShieldPath(tier.id)}" alt="" loading="lazy" data-png-webp-fallback>
        </span>
        <span class="achievement-tier-option-label">${tier.label}</span>
      </button>`).join('');

    installPngWebpFallbacks(selector);
    selector.querySelectorAll('[data-tier-id]').forEach(button => {
      button.addEventListener('click', () => {
        const nextTier = button.dataset.tierId;
        if (!tiers.some(tier => tier.id === nextTier) || nextTier === selectedTierId) return;
        selectedTierId = nextTier;
        selectedBadgeKey = null;
        updateTierSelectorState();
        renderTierContentWithTransition();
      });
    });
  }

  function renderTierProgress(entries, unlocked) {
    const panel = document.getElementById('achievement-tier-progress');
    if (!panel) return;
    const tier = tiers.find(item => item.id === selectedTierId) || tiers[0];
    const tierIndex = tiers.findIndex(item => item.id === tier.id);
    panel.className = 'achievement-tier-progress tier-' + tier.id +
      (panel.classList.contains('is-switching') ? ' is-switching' : '');
    const earned = entries.filter(entry => isBadgeEarned(entry, tier.id, unlocked)).length;
    const total = entries.length;
    const percentage = total ? Math.round((earned / total) * 100) : 0;

    panel.innerHTML = `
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
    installPngWebpFallbacks(panel);
  }


  function closeBadgeDetail() {
    const detail = document.getElementById('achievement-badge-detail');
    if (!detail || detail.hidden) return;
    detail.hidden = true;
    detail.innerHTML = '';
    selectedBadgeKey = null;
    document.body.classList.remove('achievement-badge-modal-open');
    document.querySelectorAll('.achievement-badge-card').forEach(button => button.setAttribute('aria-pressed', 'false'));
  }

  function installBadgeModalStyles() {
    if (document.getElementById('achievement-badge-modal-styles')) return;
    const style = document.createElement('style');
    style.id = 'achievement-badge-modal-styles';
    style.textContent = [
      '#achievement-badge-detail.achievement-badge-detail{position:fixed;inset:0;z-index:11900;display:grid;place-items:center;margin:0;padding:18px;border:0;border-radius:0;background:transparent}',
      '#achievement-badge-detail.achievement-badge-detail[hidden]{display:none}',
      '.achievement-badge-detail-backdrop{position:absolute;inset:0;background:rgba(3,6,14,.8);backdrop-filter:blur(9px)}',
      '.achievement-badge-detail-dialog{position:relative;z-index:1;display:flex;align-items:center;gap:20px;width:min(100%,480px);max-height:88dvh;overflow:auto;padding:22px;border:1px solid rgba(117,143,235,.3);border-radius:22px;background:linear-gradient(145deg,var(--surface),var(--surface-soft));box-shadow:0 24px 80px rgba(0,0,0,.48);animation:achievement-detail-arrive .22s ease-out}',
      '.achievement-badge-detail-art{flex:0 0 112px;width:112px;height:112px;align-self:center;display:grid;place-items:center}',
      '.achievement-badge-detail-art img{display:block;width:100%;height:100%;object-fit:contain}',
      '.achievement-badge-detail-copy{flex:1;min-width:0}',
      '.achievement-badge-detail-topline{display:flex;align-items:center;justify-content:space-between;gap:12px}',
      '.achievement-badge-detail-copy h3{margin:8px 0 14px;font-size:20px}',
      '.achievement-badge-detail-close{flex:0 0 34px;width:34px;height:34px;border:1px solid var(--border);border-radius:50%;background:var(--surface-soft);color:var(--text-primary);font-size:22px;cursor:pointer}',
      '.achievement-badge-detail-copy p{margin:0;color:var(--text-secondary);font-size:13px;line-height:1.65}',
      'body.achievement-badge-modal-open{overflow:hidden}',
      '.achievement-badge-status{font-size:13px}',
      '.achievement-badge-card.is-locked .achievement-badge-status{background:#343b4b;color:#e1e6f2}',
      '.achievement-badge-card.is-earned .achievement-badge-status{background:#5273e8;color:#fff;box-shadow:0 0 0 2px rgba(82,115,232,.2)}',
      '@keyframes achievement-detail-arrive{from{opacity:0;transform:translateY(10px) scale(.98)}to{opacity:1;transform:translateY(0) scale(1)}}',
      '@media(max-width:520px){#achievement-badge-detail.achievement-badge-detail{padding:14px}.achievement-badge-detail-dialog{align-items:flex-start;gap:13px;padding:16px;border-radius:19px}.achievement-badge-detail-art{flex-basis:82px;width:82px;height:82px}.achievement-badge-detail-copy h3{font-size:17px;margin:7px 0 11px}}',
      '@media(prefers-reduced-motion:reduce){.achievement-badge-detail-dialog{animation:none}}'
    ].join('');
    document.head.appendChild(style);
  }

  function renderBadgeDetail(entry, tierId, earned) {
    const detail = document.getElementById('achievement-badge-detail');
    if (!detail || !entry) return;
    installBadgeModalStyles();
    const tier = tiers.find(item => item.id === tierId) || tiers[0];
    const art = badgeArtPath(tierId, entry);
    detail.innerHTML =
      '<div class="achievement-badge-detail-backdrop" data-badge-detail-dismiss></div>' +
      '<section class="achievement-badge-detail-dialog" role="dialog" aria-modal="true" aria-labelledby="achievement-badge-detail-title" aria-describedby="achievement-badge-detail-description">' +
        '<div class="achievement-badge-detail-art">' +
          (art
            ? '<img src="' + art + '" alt="' + escapeHTML(entry.name) + ' medallion" data-png-webp-fallback>'
            : '<span class="achievement-badge-art-placeholder" aria-hidden="true"></span>') +
        '</div>' +
        '<div class="achievement-badge-detail-copy">' +
          '<div class="achievement-badge-detail-topline"><span class="section-kicker">' + tier.label.toUpperCase() + ' ACHIEVEMENT</span><button class="achievement-badge-detail-close" type="button" aria-label="Close badge details">×</button></div>' +
          '<h3 id="achievement-badge-detail-title">' + escapeHTML(entry.name) + '</h3>' +
          '<div class="achievement-challenge-label">HOW TO EARN</div>' +
          '<p id="achievement-badge-detail-description">' + escapeHTML(entry.description) + '</p>' +
          '<span class="achievement-badge-state ' + (earned ? 'is-earned' : 'is-locked') + '"><span aria-hidden="true">' + (earned ? '✓' : '🔒') + '</span>' + (earned ? 'Earned' : 'Not earned yet') + '</span>' +
        '</div>' +
      '</section>';
    installPngWebpFallbacks(detail);
    detail.hidden = false;
    document.body.classList.add('achievement-badge-modal-open');
    detail.querySelector('.achievement-badge-detail-close').addEventListener('click', closeBadgeDetail);
    detail.querySelector('[data-badge-detail-dismiss]').addEventListener('click', closeBadgeDetail);
    const onEscape = event => {
      if (event.key === 'Escape' && !detail.hidden) {
        closeBadgeDetail();
        document.removeEventListener('keydown', onEscape);
      }
    };
    document.addEventListener('keydown', onEscape);
    detail.querySelector('.achievement-badge-detail-close').focus();
  }

  function renderBadgeGrid(entries, unlocked) {
    const grid = document.getElementById('achievement-badge-grid');
    const heading = document.getElementById('achievement-tier-heading');
    const detail = document.getElementById('achievement-badge-detail');
    if (!grid) return;

    const tier = tiers.find(item => item.id === selectedTierId) || tiers[0];
    if (heading) heading.textContent = 'Your Badges';
    if (detail) {
      detail.hidden = true;
      detail.innerHTML = '';
      document.body.classList.remove('achievement-badge-modal-open');
    }

    grid.dataset.tierId = tier.id;
    grid.innerHTML = collections.map(collection => {
      const collectionEntries = entries.filter(entry => entry.collectionId === collection.id);
      if (!collectionEntries.length) return '';
      return `
        <section class="achievement-collection-section" data-collection-id="${collection.id}"
          aria-labelledby="achievement-collection-${collection.id}">
          <header class="achievement-collection-heading">
            <div class="achievement-collection-title-wrap">
              <span class="achievement-collection-icon" aria-hidden="true">${escapeHTML(collection.icon || '✦')}</span>
              <div>
                <h3 id="achievement-collection-${collection.id}">${escapeHTML(collection.name)}</h3>
                <p>${escapeHTML(collection.description || '')}</p>
              </div>
            </div>
            <span class="achievement-collection-count">${collectionEntries.length} badges</span>
          </header>
          <div class="achievement-collection-badges">
            ${collectionEntries.map(entry => {
              const index = entries.indexOf(entry);
              const earned = isBadgeEarned(entry, tier.id, unlocked);
              const art = badgeArtPath(tier.id, entry);
              return `
                <button class="achievement-badge-card ${earned ? 'is-earned' : 'is-locked'}" type="button"
                  data-badge-index="${index}" data-tier-id="${tier.id}" aria-pressed="false">
                  <span class="achievement-badge-art">
                    ${art
                      ? `<img src="${art}" alt="" loading="lazy" data-png-webp-fallback>`
                      : `<span class="achievement-badge-art-placeholder" aria-hidden="true"></span>`}
                  ${earned ? '' : '<span class="achievement-badge-lock" aria-hidden="true">🔒</span>'}
                  </span>
                  <strong>${escapeHTML(entry.name)}</strong>
                </button>`;
            }).join('')}
          </div>
        </section>`;
    }).join('');
    installPngWebpFallbacks(grid);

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
    const medallion = document.getElementById('achievement-celebration-medallion');
    const title = document.getElementById('achievement-celebration-title');
    const name = document.getElementById('achievement-celebration-name');
    const description = document.getElementById('achievement-celebration-description');
    const tierLabel = document.getElementById('achievement-celebration-tier');
    const fallbackMedallion = 'assets/achievements/progression/progression-' + tierId + '.png';
    const achievementEntry = badgeEntries().find(entry => entry.name === data.achievementName);
    const imagePath = badgeArtPath(tierId, achievementEntry) || fallbackMedallion;

    if (title) title.textContent = data.headline || 'You did it!';
    if (name) name.textContent = data.achievementName || 'A new achievement';
    if (description) description.textContent = data.description || 'A new milestone is yours.';
    if (tierLabel) tierLabel.textContent = tier.label.toUpperCase() + ' ACHIEVEMENT';
    if (medallion) {
      setPngWebpImageSource(medallion, imagePath, fallbackMedallion);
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
        medallionSrc: badgeArtPath('bronze', achievement) || tierShieldPath('bronze')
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
      render();
    }
  };
})();
