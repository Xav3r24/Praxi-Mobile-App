'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'www', 'index.html'), 'utf8');
const achievements = fs.readFileSync(path.join(root, 'www', 'achievements.js'), 'utf8');
const styles = fs.readFileSync(path.join(root, 'www', 'achievements.css'), 'utf8');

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

test('Badge artwork is mapped to the achievement with the matching identity', () => {
  assert.match(achievements, /'First Steps': 'first-steps'/);
  assert.match(achievements, /'Building Momentum': 'building-momentum'/);
  assert.match(achievements, /'Word Seeker'/);
  assert.match(achievements, /'Curious Mind': 'curious-mind'/);
  assert.match(achievements, /'Deep Thinker': 'deep-thinker'/);
  assert.match(achievements, /'Spirit of Fellowship': 'spirit-of-fellowship'/);
  assert.doesNotMatch(achievements, /'Curious Mind': 'spirit-of-fellowship'/);
  assert.doesNotMatch(achievements, /'Spirit of Fellowship': 'curious-mind'/);
});

test('Every configured artwork key exists in at least one tier folder', () => {
  const match = achievements.match(/const badgeArtKeys = (\{[\s\S]*?\n  \});/);
  assert.ok(match, 'badgeArtKeys mapping should exist');
  const mapping = Function('"use strict"; return (' + match[1] + ');')();
  const tiers = ['bronze', 'silver', 'gold', 'diamond', 'legendary'];
  for (const [achievement, artKey] of Object.entries(mapping)) {
    const found = tiers.some(tier => {
      const base = path.join(root, 'www', 'assets', 'achievements', 'badges', tier, artKey);
      return fs.existsSync(base + '.png') || fs.existsSync(base + '.webp');
    });
    assert.ok(found, achievement + ' points to missing artwork key ' + artKey);
  }
});

test('Achievements are rendered in their own named collection sections', () => {
  assert.match(achievements, /collectionName: collection\.name/);
  assert.match(achievements, /collections\.map\(collection =>/);
  assert.match(achievements, /class="achievement-collection-section"/);
  assert.match(achievements, /data-collection-id=/);
  assert.match(achievements, /achievement-collection-badges/);
});

test('Tier selection has restrained tier-specific shield and badge highlights', () => {
  for (const tier of ['bronze', 'silver', 'gold', 'diamond', 'legendary']) {
    assert.match(styles, new RegExp('achievement-tier-option\\.is-active\\[data-tier-id="' + tier + '"\\]'));
    assert.match(styles, new RegExp('achievement-tier-progress\\.tier-' + tier));
    assert.match(styles, new RegExp('achievement-badge-grid\\[data-tier-id="' + tier + '"\\]'));
  }
});

test('Badge artwork failures and achievements without custom art receive their own symbol fallback', () => {
  assert.match(achievements, /achievement-badge-symbol/);
  assert.match(achievements, /installPngWebpFallbacks/);
  assert.match(achievements, /setPngWebpImageSource/);
  assert.match(achievements, /webpAttempted/);
});
