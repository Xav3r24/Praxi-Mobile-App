'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'www', 'index.html'), 'utf8');
const achievements = fs.readFileSync(path.join(root, 'www', 'achievements.js'), 'utf8');

test('Growth and Insights page is absent from the mobile interface', () => {
  assert.doesNotMatch(html, /page-growth|Growth &amp; Insights|growth-experience\.js|growth-intelligence\.js/i);
});

test('Achievements page provides the five-tier selector and progress display', () => {
  assert.match(html, /id="achievement-tier-selector"/);
  assert.match(html, /id="achievement-tier-progress"/);
  assert.match(html, /id="achievement-badge-grid"/);
  assert.match(achievements, /progression\/progression-/);
});

test('Achievement badges are flattened into one tier-based list', () => {
  assert.match(achievements, /function badgeEntries\(\)/);
  assert.match(achievements, /collections\.flatMap/);
  assert.match(achievements, /function renderBadgeGrid/);
  assert.doesNotMatch(html, /achievement-collections|achievement-detail"/);
});
