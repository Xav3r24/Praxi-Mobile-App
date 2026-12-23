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
    { id: 'excellence-in-action', name: 'Excellence in Action', description: 'Daily goals, discipline and consistent action.', icon: '🎯', preview: 'assets/achievements/badges/bronze/first-steps.png', tierPath: tier => `assets/achievements/badges/${tier}/first-steps.png`, available: true },
    { id: 'word-at-work', name: 'The Word at Work', description: 'Growing through Rhapsody reading and engagement.', icon: '📖', preview: 'assets/achievements/collections/word-at-work/bronze.png', tierPath: tier => `assets/achievements/collections/word-at-work/${tier}.png`, available: true },
    { id: 'mind-of-excellence', name: 'Mind of Excellence', description: 'Focus, learning, clarity and mental development.', icon: '🧠', preview: '', tierPath: null, available: false },
    { id: 'life-of-devotion', name: 'Life of Devotion', description: 'Prayer, fellowship and a steady walk with God.', icon: '🙏', preview: 'assets/achievements/collections/life-of-devotion/bronze.png', tierPath: tier => `assets/achievements/collections/life-of-devotion/${tier}.png`, available: true },
    { id: 'digital-wisdom', name: 'Digital Wisdom', description: 'Intentional technology use and healthy digital habits.', icon: '📱', preview: 'assets/achievements/collections/digital-wisdom/bronze.png', tierPath: tier => `assets/achievements/collections/digital-wisdom/${tier}.png`, available: true },
    { id: 'victors-arena', name: "Victors' Arena", description: 'Skill, personal records and victories in Praxi games.', icon: '🏆', preview: 'assets/achievements/collections/victors-arena/bronze.png', tierPath: tier => `assets/achievements/collections/victors-arena/${tier}.png`, available: true },
    { id: 'distinctions-of-honour', name: 'Distinctions of Honour', description: 'Special recognition, rare milestones and seasonal awards.', icon: '🌟', preview: '', tierPath: null, available: false }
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
      detail.innerHTML = '<div class="achievement-detail-empty"><span aria-hidden="true">✦</span><div><strong>Choose a collection</strong><p>Select any collection above to explore its medallion tiers and artwork.</p></div></div>';
      return;
    }

    const tierItems = tiers.map(tier => {
      const src = collection.tierPath ? collection.tierPath(tier.id) : '';
      const art = src
        ? `<img src="${src}" alt="${tier.label} medallion" loading="lazy" onerror="this.outerHTML='<span class=&quot;tier-placeholder&quot; aria-hidden=&quot;true&quot;>✦</span>'">`
        : '<span class="tier-placeholder" aria-hidden="true">✦</span>';
      return `<div class="achievement-tier-item">${art}<strong>${tier.label}</strong><small>${src ? 'Medallion artwork' : 'Artwork in progress'}</small></div>`;
    }).join('');

    detail.innerHTML = `
      <div class="achievement-detail-header">
        <div><h3>${escapeHTML(collection.name)}</h3><p>${escapeHTML(collection.description)} The five tiers are shown below. Achievement awards will appear here after their qualifying activity is implemented and recorded.</p></div>
        <span class="achievement-detail-status">${collection.available ? 'Artwork available' : 'Artwork in progress'}</span>
      </div>
      <div class="achievement-tier-grid">${tierItems}</div>`;
    detail.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  window.PraxiAchievements = {
    render() {
      renderCards();
      renderDetail();
    }
  };
})();
