'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'www', 'index.html'), 'utf8');
const achievements = fs.readFileSync(path.join(root, 'www', 'achievements.js'), 'utf8');
const styles = fs.readFileSync(path.join(root, 'www', 'achievements.css'), 'utf8');
const floatingService = fs.readFileSync(path.join(root, 'android', 'app', 'src', 'main', 'java', 'com', 'praxi', 'mobile', 'FloatingCompanionService.java'), 'utf8');

function readCollections() {
  const match = achievements.match(/const collections = (\[[\s\S]*?\n  \]);/);
  assert.ok(match, 'collection definitions should exist');
  return Function('"use strict"; return (' + match[1] + ');')();
}

test('Growth and Insights page is absent from the mobile interface', () => {
  assert.doesNotMatch(html, /page-growth|Growth &amp; Insights|growth-experience\.js|growth-intelligence\.js/i);
});

test('Achievements page provides all five progression tiers', () => {
  assert.match(html, /id="achievement-tier-selector"/);
  assert.match(html, /id="achievement-tier-progress"/);
  assert.match(html, /id="achievement-badge-grid"/);
  for (const tier of ['bronze', 'silver', 'gold', 'diamond', 'legendary']) {
    assert.match(achievements, new RegExp("id: '" + tier + "'"));
    assert.match(styles, new RegExp('data-tier-id="' + tier + '"'));
    assert.match(styles, new RegExp('tier-' + tier));
  }
});

test('Every achievement appears in its intended collection and in the intended order', () => {
  const actual = Object.fromEntries(readCollections().map(collection => [
    collection.id,
    collection.achievements.map(item => item.name)
  ]));
  assert.deepEqual(actual, {
    'excellence-in-action': ['First Steps', 'Getting Things Done', 'Building Momentum', 'Steadfast', 'Action Taker'],
    'word-at-work': ['First Encounter', 'Daily Bread', 'Word Seeker', 'Rooted in the Word', 'Word Driven', 'Established in the Word', 'Abounding in the Word'],
    'mind-of-excellence': ['Curious Mind', 'Deep Thinker', 'Pattern Finder'],
    'life-of-devotion': ['First Devotion', 'Quiet Moments', 'Prayerful Heart', 'Faithful', 'Devoted Soul', 'Spirit of Fellowship', 'Life of Devotion'],
    'digital-wisdom': ['Digital Awakening', 'Time Keeper', 'Mindful User', 'Digital Balance', 'Focus Mode', 'Digital Guardian', 'Master of Balance'],
    'victors-arena': ['First Victory', 'Game On', 'Rising Challenger', 'Sharpshooter', 'Unstoppable', 'High Scorer', 'Arena Champion'],
    'distinctions-of-honour': []
  });
});

test('Each available badge artwork is explicitly attached to its achievement inside its collection', () => {
  const collections = readCollections();
  const expected = {
    'First Steps': 'first-steps',
    'Getting Things Done': 'getting-things-done',
    'Building Momentum': 'building-momentum',
    'Action Taker': 'action-taker',
    'Rooted in the Word': 'rooted-in-the-word',
    'First Devotion': 'first-devotion',
    'Quiet Moments': 'quiet-moments',
    'Faithful': 'faithful',
    'Spirit of Fellowship': 'spirit-of-fellowship',
    'Curious Mind': 'curious-mind',
    'Deep Thinker': 'deep-thinker',
    'Pattern Finder': 'pattern-finder',
    'Digital Awakening': 'digital-awakening',
    'Digital Balance': 'digital-balance',
    'First Victory': 'first-victory',
    'Rising Challenger': 'rising-challenger',
    'Arena Champion': 'arena-champion'
  };
  const assigned = {};
  for (const collection of collections) {
    for (const achievement of collection.achievements) {
      if (achievement.artKey) {
        assert.equal(achievement.artKey, expected[achievement.name], achievement.name + ' artwork assignment');
        assigned[achievement.name] = achievement.artKey;
      }
    }
  }
  assert.deepEqual(assigned, expected);
  assert.doesNotMatch(achievements, /const badgeArtKeys/);
});

test('Every configured artwork key exists in at least one tier folder', () => {
  const collections = readCollections();
  const tiers = ['bronze', 'silver', 'gold', 'diamond', 'legendary'];
  for (const collection of collections) {
    for (const achievement of collection.achievements) {
      if (!achievement.artKey) continue;
      const found = tiers.some(tier => {
        const base = path.join(root, 'www', 'assets', 'achievements', 'badges', tier, achievement.artKey);
        return fs.existsSync(base + '.png') || fs.existsSync(base + '.webp');
      });
      assert.ok(found, achievement.name + ' points to missing artwork key ' + achievement.artKey);
    }
  }
});

test('Every image in a tier folder belongs to a configured achievement', () => {
  const keys = new Set(readCollections().flatMap(collection =>
    collection.achievements.map(item => item.artKey).filter(Boolean)
  ));
  for (const tier of ['bronze', 'silver', 'gold', 'diamond', 'legendary']) {
    const folder = path.join(root, 'www', 'assets', 'achievements', 'badges', tier);
    for (const filename of fs.readdirSync(folder)) {
      if (!/\.(png|webp)$/i.test(filename)) continue;
      assert.ok(keys.has(filename.replace(/\.(png|webp)$/i, '')), tier + '/' + filename + ' is not assigned to an achievement');
    }
  }
});

test('Tier selection has restrained tier-specific shield and badge highlights', () => {
  for (const tier of ['bronze', 'silver', 'gold', 'diamond', 'legendary']) {
    assert.match(styles, new RegExp('achievement-tier-option\\.is-active\\[data-tier-id="' + tier + '"\\]'));
    assert.match(styles, new RegExp('achievement-tier-progress\\.tier-' + tier));
    assert.match(styles, new RegExp('achievement-badge-grid\\[data-tier-id="' + tier + '"\\]'));
    assert.match(styles, new RegExp('achievement-tier-option\\.is-active\\[data-tier-id="' + tier + '"\\] \\.achievement-tier-shield::after'));
  }
});

test('Badge cards show artwork and names without emoji fallbacks', () => {
  assert.doesNotMatch(achievements, /achievement-badge-symbol|entry\.symbol/);
  assert.match(achievements, /achievement-badge-art-placeholder/);
  assert.match(achievements, /installPngWebpFallbacks/);
  assert.match(achievements, /setPngWebpImageSource/);
  assert.match(achievements, /badgeEntries\(\)\.find\(entry => entry\.name === data\.achievementName\)/);
  assert.match(achievements, /webpAttempted/);
});


test('Tier changes preserve the existing shield selector and ease the changing content', () => {
  assert.match(achievements, /existingButtons\.length === tiers\.length/);
  assert.match(achievements, /updateTierSelectorState\(\)/);
  assert.match(achievements, /renderTierContentWithTransition\(\)/);
  assert.match(styles, /achievement-badge-grid\.is-switching/);
  assert.match(styles, /cubic-bezier\(\.22,\.7,\.25,1\)/);
});

test('Achievement heading is shown without a grey count counter', () => {
  assert.match(html, /<h2 id="achievement-tier-heading">Your Badges<\/h2>/);
  assert.doesNotMatch(html, /achievement-badge-count/);
  assert.doesNotMatch(achievements, /achievement-badge-count|const count = document\.getElementById/);
  assert.match(achievements, /heading\.textContent = 'Your Badges'/);
});

test('Real badge artwork has no extra empty shield layer in the detail view', () => {
  assert.match(achievements, /<img src="' \+ art \+ '" alt="' \+ escapeHTML\(entry\.name\) \+ ' medallion"/);
  assert.doesNotMatch(achievements, /achievement-badge-detail-art[\s\S]{0,220}hidden data-image-fallback/);
  assert.match(styles, /achievement-badge-detail-art \{[\s\S]*?place-items:center/);
});

test('Unearned badge cards display a corner lock icon', () => {
  assert.match(achievements, /earned \? '' : '<span class="achievement-badge-lock"/);
  assert.match(styles, /\.achievement-badge-art \.achievement-badge-lock\s*\{[\s\S]*?position:absolute/);
  assert.match(achievements, /achievement-badge-art[\s\S]{0,500}achievement-badge-lock[\s\S]{0,180}<strong>/);
});


test('Dormant Eye reveals an explicit disable control on long press', () => {
  assert.match(floatingService, /postDelayed\(revealDismissControl, 550L\)/);
  assert.match(floatingService, /close\.setText\("×"\)/);
  assert.match(floatingService, /close\.setOnClickListener/);
  assert.match(floatingService, /putBoolean\("floatingCompanionEnabled", false\)/);
  assert.match(floatingService, /stopSelf\(\)/);
  assert.match(floatingService, /if \(!longPressTriggered\)\s*\{\s*showManualCompanion\(\)/);
  assert.match(floatingService, /return START_NOT_STICKY/);
});


test('Imported badge artwork is connected to its matching achievements', () => {
  const expected = [
    'First Encounter bronze.png', 'First Encounter silver.png', 'First encounter gold.png',
    'first encounter diamond.png', 'first encounter legendary.png',
    'word driven bronze.png', 'word driven silver.png', 'word driven gold.png',
    'word driven diamond.png', 'word driven Legendary .png',
    'devoted soul bronze.png', 'devoted soul silver.png', 'devoted soul gold.png',
    'devoted soul diamond.png', 'InShot_20261223_140529579.png'
  ];
  for (const filename of expected) {
    const png = path.join(root, 'www', 'assets', 'achievements', 'badges', filename);
    const webp = png.replace(/\\.png$/i, '.webp');
    assert.ok(fs.existsSync(png) || fs.existsSync(webp), 'missing imported badge artwork: ' + filename);
  }
  for (const tier of ['bronze', 'gold']) {
    const png = path.join(root, 'www', 'assets', 'achievements', 'badges', tier, 'rooted-in-the-word.png');
    const webp = png.replace(/\\.png$/i, '.webp');
    assert.ok(fs.existsSync(png) || fs.existsSync(webp), 'missing Rooted in the Word ' + tier + ' artwork');
  }
  assert.match(achievements, /SPECIAL_BADGE_ART/);
  assert.match(achievements, /'First Encounter'/);
  assert.match(achievements, /'Word Driven'/);
  assert.match(achievements, /'Devoted Soul'/);
  assert.match(achievements, /'Time Keeper'/);
  assert.match(achievements, /deep-thinker/);
});

test('The Badges heading has no redundant progress shield or pentagon fallback', () => {
  assert.match(html, /<h2 id="achievement-tier-heading">Your Badges<\/h2>/);
  assert.doesNotMatch(achievements, /achievement-progress-shield/);
  assert.doesNotMatch(achievements, /achievement-tier-shield-fallback|⬟/);
});
