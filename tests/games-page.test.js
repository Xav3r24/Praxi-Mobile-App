'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'www', 'index.html'), 'utf8');
const styles = fs.readFileSync(path.join(root, 'www', 'games.css'), 'utf8');
const gameUi = fs.readFileSync(path.join(root, 'www', 'games.js'), 'utf8');
const scramble = require('../www/js/scramble-core.js');
const wordBank = require('../www/js/word-bank.js');

test('Arcade keeps Word Scramble playable and SOAR clearly in development', () => {
  assert.match(html, /id="page-games"/);
  assert.match(html, /id="start-word-scramble"/);
  assert.match(html, /Word Scramble/);
  assert.match(html, /id="arcade-soar-card"/);
  assert.match(html, /IN DEVELOPMENT/);
  assert.match(html, /id="open-soar"/);
});

test('Word Scramble screen contains its full play and results flow', () => {
  for (const id of [
    'page-word-scramble', 'word-scramble-back', 'scramble-progress',
    'scramble-score-label', 'scramble-progress-fill', 'scramble-word',
    'scramble-length', 'scramble-category', 'scramble-input',
    'scramble-feedback', 'scramble-hint-button', 'scramble-submit',
    'scramble-skip', 'scramble-next', 'scramble-results',
    'scramble-result-title', 'scramble-replay'
  ]) {
    assert.ok(html.includes('id="' + id + '"'), 'missing game UI element: ' + id);
  }
  assert.match(styles, /\.scramble-letter/);
  assert.match(styles, /\.scramble-progress-fill/);
  assert.match(styles, /prefers-reduced-motion/);
});

test('Scrambled letters are rendered as individual tiles and Praxi reacts to answers', () => {
  assert.match(gameUi, /document\.createElement\('span'\)/);
  assert.match(gameUi, /scramble-letter/);
  assert.match(gameUi, /praxi-happy\.png/);
  assert.match(gameUi, /praxi-worried\.png/);
  assert.match(gameUi, /scramble-progress-fill/);
});

test('Offline word bank contains at least 40 valid, non-identical scrambles', () => {
  assert.ok(wordBank.length >= 40);
  for (const entry of wordBank) {
    assert.ok(scramble.isValidScramble(entry.answer, entry.scramble), entry.answer + ' has an invalid scramble');
  }
});

test('A normal round contains ten unique puzzles', () => {
  const round = scramble.createRound(scramble.ensureBank(wordBank), 10, () => 0.37);
  assert.equal(round.puzzles.length, 10);
  assert.equal(new Set(round.puzzles.map(puzzle => puzzle.answer)).size, 10);
});

test('Hints reduce points and repeat submissions cannot award points twice', () => {
  const round = scramble.createRound([{ answer: 'FAITH', scramble: 'FATIH', hint: 'Trust in God.' }], 1);
  assert.equal(scramble.useHint(round), 'Trust in God.');
  const first = scramble.submitAnswer(round, 'faith');
  const second = scramble.submitAnswer(round, 'FAITH');
  assert.equal(first.status, 'correct');
  assert.equal(first.awarded, 5);
  assert.equal(second.status, 'locked');
  assert.equal(round.score, 5);
});

test('Skipping a puzzle reveals its answer without awarding points', () => {
  const round = scramble.createRound([{ answer: 'GRACE', scramble: 'CGEAR' }], 1);
  const result = scramble.skipPuzzle(round);
  assert.equal(result.status, 'skipped');
  assert.equal(result.answer, 'GRACE');
  assert.equal(round.score, 0);
});
