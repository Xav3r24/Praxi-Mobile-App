'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'www', 'js', 'store.js'), 'utf8');

function makeStore(initial) {
  const values = new Map(Object.entries(initial || {}));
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
  vm.runInNewContext(source, sandbox, { filename: 'store.js' });
  return { store: sandbox.window.PraxiStore, values };
}

test('legacy Arcade stats load with a zeroed shared coin wallet', () => {
  const { store } = makeStore({
    'praxi.arcade': JSON.stringify({ bestScore: 42, roundsPlayed: 3, bestAccuracy: 90, lastPlayedAt: 123 })
  });
  const stats = store.getArcadeStats();
  assert.equal(stats.bestScore, 42);
  assert.equal(stats.roundsPlayed, 3);
  assert.equal(stats.coins, 0);
  assert.equal(stats.coinsEarned, 0);
  assert.equal(stats.coinsByGame.wordScramble, 0);
  assert.equal(stats.wordScramble.achievements.wordsmith, false);
});

test('coins from separate games accumulate in one wallet and retain per-game totals', () => {
  const { store } = makeStore();
  store.awardArcadeCoins(10, 'Word Scramble level completed', { game: 'wordScramble', difficulty: 'easy' });
  store.awardArcadeCoins(20, 'Memory Match board completed', { game: 'memoryMatch', difficulty: 'medium' });
  const stats = store.getArcadeStats();
  assert.equal(stats.coins, 30);
  assert.equal(stats.coinsEarned, 30);
  assert.equal(stats.coinsByGame.wordScramble, 10);
  assert.equal(stats.coinsByGame.memoryMatch, 20);
  assert.equal(stats.coinHistory.length, 2);
});

test('saving game achievements does not overwrite the shared wallet or Arcade scores', () => {
  const { store } = makeStore();
  store.awardArcadeCoins(35, 'Word Scramble level completed', { game: 'wordScramble', difficulty: 'hard' });
  store.saveArcadeStats({ bestScore: 120, roundsPlayed: 1 });
  store.saveWordScrambleProgress({
    achievements: { wordsmith: true, quickThinker: true },
    puzzlesCompleted: 1
  });
  const stats = store.getArcadeStats();
  assert.equal(stats.coins, 35);
  assert.equal(stats.coinsByGame.wordScramble, 35);
  assert.equal(stats.bestScore, 120);
  assert.equal(stats.roundsPlayed, 1);
  assert.equal(stats.wordScramble.achievements.wordsmith, true);
  assert.equal(stats.wordScramble.achievements.quickThinker, true);
  assert.equal(stats.wordScramble.achievements.masterOfWords, false);
});

test('invalid or negative coin rewards cannot reduce the Arcade balance', () => {
  const { store } = makeStore();
  store.awardArcadeCoins(15, 'Word Scramble level completed', { game: 'wordScramble' });
  store.awardArcadeCoins(-100, 'invalid reward', { game: 'wordScramble' });
  assert.equal(store.getArcadeStats().coins, 15);
});

test('Arcade game progress preserves achievement claim receipts separately from unlocks', () => {
  const { store } = makeStore();
  store.saveWordScrambleProgress({ achievements: { puzzleVeteran: true }, claimedAchievements: { puzzleVeteran: true }, puzzlesCompleted: 25 });
  store.saveMemoryMatchProgress({ achievements: { memoryLegend: true }, claimedAchievements: { memoryLegend: true }, boardsCompleted: 50, bestTime: { easy: 40, medium: 0, hard: 0 } });
  const stats = store.getArcadeStats();
  assert.equal(stats.wordScramble.achievements.puzzleVeteran, true);
  assert.equal(stats.wordScramble.claimedAchievements.puzzleVeteran, true);
  assert.equal(stats.memoryMatch.achievements.memoryLegend, true);
  assert.equal(stats.memoryMatch.claimedAchievements.memoryLegend, true);
  assert.equal(stats.memoryMatch.bestTime.easy, 40);
});
