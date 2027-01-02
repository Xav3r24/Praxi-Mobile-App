'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Core = require('../www/js/memory-match-core.js');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'www', 'index.html'), 'utf8');
const game = fs.readFileSync(path.join(root, 'www', 'memory-match.js'), 'utf8');
const styles = fs.readFileSync(path.join(root, 'www', 'games.css'), 'utf8');
const storeSource = fs.readFileSync(path.join(root, 'www', 'js', 'store.js'), 'utf8');

function seededRandom() {
  let seed = 7919;
  return function () {
    seed = (seed * 48271) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

test('Memory Match creates the requested number of unique picture pairs', () => {
  const images = Array.from({ length: 17 }, (_, i) => ({ id: 'image-' + i, src: 'assets/' + i + '.jpg' }));
  for (const pairs of [4, 6, 8, 10, 12]) {
    const result = Core.createDeck(images, pairs, seededRandom());
    assert.equal(result.cards.length, pairs * 2);
    assert.equal(result.selectedImageIds.length, pairs);
    assert.equal(new Set(result.selectedImageIds).size, pairs);
    const counts = new Map();
    result.cards.forEach(card => counts.set(card.pairId, (counts.get(card.pairId) || 0) + 1));
    assert.equal(counts.size, pairs);
    for (const count of counts.values()) assert.equal(count, 2);
  }
});

test('Memory Match only treats two different cards from the same picture as a match', () => {
  const a = { id: 'a-1', pairId: 'a' };
  const a2 = { id: 'a-2', pairId: 'a' };
  const b = { id: 'b-1', pairId: 'b' };
  assert.equal(Core.isMatch(a, a2), true);
  assert.equal(Core.isMatch(a, a), false);
  assert.equal(Core.isMatch(a, b), false);
});

test('Memory Match difficulty rewards and timer formatting are stable', () => {
  assert.equal(Core.rewardForDifficulty('easy'), 10);
  assert.equal(Core.rewardForDifficulty('medium'), 20);
  assert.equal(Core.rewardForDifficulty('hard'), 35);
  assert.equal(Core.rewardForDifficulty('expert'), 50);
  assert.equal(Core.rewardForDifficulty('master'), 75);
  assert.equal(Core.formatTime(0), '00:00');
  assert.equal(Core.formatTime(65), '01:05');
  assert.equal(Core.formatTime(600), '10:00');
});

test('Arcade contains a playable Memory Match card and its own game page', () => {
  assert.match(html, /id="start-memory-match"/);
  assert.match(html, /id="page-memory-match"/);
  assert.match(html, /id="memory-match-board"/);
  assert.match(html, /id="memory-match-coin-balance"/);
  assert.match(html, /id="memory-match-replay"/);
  assert.match(html, /js\/memory-match-core\.js/);
  assert.match(html, /memory-match\.js/);
  assert.match(styles, /\.memory-match-board/);
  assert.match(styles, /\.memory-match-card\.is-matched/);
  assert.match(game, /awardArcadeCoins\(reward, 'Memory Match board completed'/);
});

test('Memory Match only references image assets that exist in the app', () => {
  const matches = [...game.matchAll(/src: 'assets\/([^']+)'/g)].map(match => decodeURIComponent(match[1]));
  assert.ok(matches.length > 8, 'expected a rotating image collection larger than eight');
  assert.equal(new Set(matches).size, matches.length, 'image paths should be unique');
  for (const relative of matches) {
    assert.ok(fs.existsSync(path.join(root, 'www', 'assets', relative)), 'missing Memory Match asset: ' + relative);
  }
});

test('Memory Match progress is persisted without replacing the shared coin wallet', () => {
  const values = new Map();
  const sandbox = {
    window: {},
    localStorage: {
      getItem(key) { return values.has(key) ? values.get(key) : null; },
      setItem(key, value) { values.set(key, String(value)); }
    },
    console,
    Date,
    Math
  };
  vm.runInNewContext(storeSource, sandbox, { filename: 'store.js' });
  const store = sandbox.window.PraxiStore;
  store.awardArcadeCoins(20, 'Memory Match board completed', { game: 'memoryMatch', difficulty: 'medium' });
  store.saveMemoryMatchProgress({
    boardsCompleted: 1,
    totalMoves: 8,
    levelsCompleted: { easy: 0, medium: 1, hard: 0, expert: 1, master: 1 },
    bestMoves: { easy: 0, medium: 8, hard: 0, expert: 18, master: 22 },
    bestTime: { easy: 0, medium: 0, hard: 0, expert: 140, master: 260 },
    lastPlayedAt: 123
  });
  const stats = store.getArcadeStats();
  assert.equal(stats.coins, 20);
  assert.equal(stats.coinsEarned, 20);
  assert.equal(stats.coinsByGame.memoryMatch, 20);
  assert.equal(stats.memoryMatch.boardsCompleted, 1);
  assert.equal(stats.memoryMatch.bestMoves.medium, 8);
  assert.equal(stats.memoryMatch.levelsCompleted.medium, 1);
  assert.equal(stats.memoryMatch.levelsCompleted.expert, 1);
  assert.equal(stats.memoryMatch.levelsCompleted.master, 1);
  assert.equal(stats.memoryMatch.bestMoves.master, 22);
});

test('Memory Match sound and music switches control separate audio channels and persist', () => {
  assert.match(html, /id="memory-match-sound-toggle"[^>]*role="switch"/);
  assert.match(html, /id="memory-match-music-toggle"[^>]*role="switch"/);
  assert.match(game, /function tone\([^]*?if\(!memorySettings\.sound\)return/);
  assert.match(game, /function startMusic\(\)\{stopMusic\(\);if\(!memorySettings\.music\)return/);
  assert.match(game, /localStorage\.setItem\('praxiMemoryMatchSettings'/);
  assert.match(game, /memorySettings\[p\[1\]\]=!memorySettings\[p\[1\]\];saveMemorySettings\(\)/);
  assert.match(game, /function startRound\s*\(\)\s*\{[^]*?audioContext\(\);/);
  assert.match(game, /if\(p\[1\]==='music'&&!memorySettings\.music\)\{stopMusic\(\);\}/);
});

test('Memory Match includes long-term challenges and claim-only achievement rewards', () => {
  assert.match(game, /id: 'memory-marathon'/);
  assert.match(game, /id: 'memory-legend'/);
  assert.match(game, /id: 'grand-master'/);
  assert.match(game, /id: 'expert-recall'/);
  assert.match(game, /id: 'master-memory'/);
  assert.match(game, /id: 'flawless-expert'/);
  assert.match(game, /id: 'flawless-master'/);
  assert.match(game, /id: 'master-streak'/);
  assert.match(game, /function claimMemoryAchievement\(id\)/);
  assert.match(game, /claimedAchievements/);
  assert.match(game, /awardArcadeCoins\(item\.reward,'Memory Match achievement:/);
  assert.match(game, /data-claim-memory/);
  assert.match(game, /bestTime: bestTime/);
});

test('Memory Match back navigation returns to difficulty selection and offers a save prompt', () => {
  assert.match(game, /if\(play&&!play\.hidden\)\{\s*if\(window\.confirm\('Would you like to save your current Memory Match game before leaving\?'/);
  assert.match(game, /showScreen\('memory-match-setup'\)/);
  assert.match(game, /data-memory-difficulty/);
  assert.match(game, /if\(setup&&!setup\.hidden\)\{\s*stopMusic\(\);showScreen\('memory-match-menu'\);startMusic\(\);return;/);
  assert.match(game, /if\(menu&&!menu\.hidden\)\{\s*stopTimer\(\);stopMusic\(\);document\.body\.classList\.remove\('memory-match-immersive'\)/);
});


test('Memory Match exposes Expert and Master boards and supports saved-game recovery', () => {
  assert.match(html, /data-memory-difficulty="expert"/);
  assert.match(html, /data-memory-difficulty="master"/);
  assert.match(html, /option value="expert"/);
  assert.match(html, /option value="master"/);
  assert.match(game, /expert: \{ pairs: 10, label: 'Expert' \}/);
  assert.match(game, /master: \{ pairs: 12, label: 'Master' \}/);
  assert.match(game, /function saveCurrentMemoryMatchGame\(\)/);
  assert.match(game, /function restoreMemoryMatchGame\(saved\)/);
  assert.match(game, /A saved Memory Match game was found/);
  assert.match(styles, /memory-match-difficulty-grid\{[^}]*auto-fit/);
});
