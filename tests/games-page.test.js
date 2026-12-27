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

test('Arcade uses the supplied promotional artwork for both games', () => {
  assert.match(html, /assets\/games\/word-scramble\/InShot_20261226_112547154\.jpg/);
  assert.match(html, /assets\/games\/memory-match\/images\/1798281149160\.jpg/);
  assert.match(html, /arcade-promo-art-word/);
  assert.match(html, /arcade-promo-art-memory/);
  assert.match(styles, /\.arcade-promo-art\{[^}]*aspect-ratio:16\/9/);
  assert.match(styles, /\.arcade-promo-art img\{[^}]*object-fit:cover/);
});

test('Arcade keeps Word Scramble playable and SOAR clearly in development', () => {
  assert.match(html, /id="page-games"/);
  assert.match(html, /id="start-word-scramble"/);
  assert.match(html, /Word Scramble/);
  assert.match(html, /id="arcade-soar-card"/);
  assert.match(html, /IN DEVELOPMENT/);
  assert.match(html, /id="open-soar"/);
});

test('Word Scramble contains setup, crossword play, and results flows', () => {
  for (const id of [
    'page-word-scramble', 'word-scramble-back', 'scramble-progress',
    'scramble-score-label', 'scramble-setup', 'scramble-begin',
    'scramble-play', 'scramble-crossword', 'scramble-input', 'scramble-feedback',
    'scramble-hint-button', 'scramble-submit', 'scramble-skip',
    'scramble-next', 'scramble-results', 'scramble-result-title',
    'scramble-replay', 'scramble-settings'
  ]) {
    assert.ok(html.includes('id="' + id + '"'), 'missing Word Scramble UI element: ' + id);
  }
  assert.doesNotMatch(html, /id="scramble-selected-label"|id="scramble-selected-status"/);
  assert.match(html, /id="scramble-next-label">NEXT<\/span>/);
  assert.doesNotMatch(html, /FIND ANOTHER WORD/);
  for (const difficulty of ['easy', 'medium', 'hard']) {
    assert.ok(html.includes('data-difficulty="' + difficulty + '"'));
  }
  for (const theme of ['midnight', 'meadow', 'sunrise', 'violet']) {
    assert.ok(html.includes('data-theme="' + theme + '"'));
    assert.ok(styles.includes('#page-word-scramble[data-board-theme="' + theme + '"]'));
  }
  assert.match(styles, /\.crossword-cell/);
  assert.match(styles, /#page-word-scramble \.crossword-cell\.is-letter/);
  assert.match(styles, /\.scramble-theme\.is-selected/);
  assert.match(styles, /\.scramble-progress-fill/);
  assert.match(styles, /prefers-reduced-motion/);
  assert.match(styles, /word-scramble-immersive/);
  assert.match(html, /word-scramble-logo\.png/);
  assert.match(html, /Word Scramble game/);
});

test('Crossword gameplay supports connected paths, selection, and answer feedback', () => {
  assert.match(gameUi, /function makeBoard\(words\)/);
  assert.match(gameUi, /placed.length<7/);
  assert.match(gameUi, /function shuffleAt\(word,fixed\)/);
  assert.match(gameUi, /function displayLetter\(p,r,c\)/);
  assert.match(gameUi, /cell\.textContent=displayLetter\(p,r,c\)/);
  assert.match(gameUi, /dataset\.boardTheme=theme/);
  assert.match(gameUi, /function select\(i\)/);
  assert.match(gameUi, /function submit\(\)/);
  assert.match(gameUi, /function hint\(\)/);
  assert.match(gameUi, /function skip\(\)/);
  assert.match(gameUi, /document\.createElement\('button'\)/);
  assert.match(gameUi, /crossword-cell/);
  assert.doesNotMatch(html, /scramble-path-legend/);
  assert.doesNotMatch(html, /ACROSS · WORD/);
  assert.match(gameUi, /praxi-happy\.png/);
  assert.match(gameUi, /praxi-worried\.png/);
  assert.match(gameUi, /scramble-progress-fill/);
});

test('Offline vocabulary contains at least 80 unique words with valid scrambles and clues', () => {
  assert.ok(wordBank.length >= 80);
  assert.equal(new Set(wordBank.map(entry => entry.answer)).size, wordBank.length);
  for (const entry of wordBank) {
    assert.ok(scramble.isValidScramble(entry.answer, entry.scramble), entry.answer + ' has an invalid scramble');
    assert.ok(entry.hint && entry.hint.trim().length > 0, entry.answer + ' is missing a clue');
    assert.ok(entry.category && entry.category.trim().length > 0, entry.answer + ' is missing a category');
  }
});

test('The offline word bank can still create a ten-word legacy core round', () => {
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


test('Word Scramble uses circular icon controls and a compact next-word action', () => {
  assert.match(html, /id="scramble-hint-button" class="scramble-tool-button"/);
  assert.match(html, /id="scramble-skip" class="scramble-tool-button"/);
  assert.match(html, /id="scramble-next" class="scramble-tool-button scramble-next-button"/);
  assert.match(html, /id="scramble-next-label"/);
  assert.match(styles, /scramble-next-wrap/);
  assert.match(styles, /align-items:center!important/);
  assert.match(styles, /margin:0 auto!important/);
  assert.match(styles, /@keyframes ws-hint-appear\{0%\{opacity:0;transform:translateX\(-50%\) translateY\(8px\) scale\(\.97\)\}100%\{opacity:1;transform:translateX\(-50%\) translateY\(0\) scale\(1\)\}\}/);
  assert.match(styles, /\.scramble-hint\{[^}]*position:fixed;z-index:9500;left:50%;top:20px/);});

test('Word Scramble plays synthesized success and level-complete sound cues', () => {
  assert.match(gameUi, /function playGameSound\(kind\)/);
  assert.match(gameUi, /settings\.scrambleSoundEnabled===false/);
  assert.match(gameUi, /playGameSound\('correct'\)/);
  assert.match(gameUi, /playGameSound\('level'\)/);
  assert.match(gameUi, /playGameSound\('tap'\)/);
  assert.match(gameUi, /playGameSound\('complete'\)/);
  assert.match(gameUi, /gameRoot\.addEventListener\('click'/);
});

test('Word Scramble places a dedicated shuffle action between hint and skip', () => { const hint = html.indexOf('id="scramble-hint-button"'); const shuffle = html.indexOf('id="scramble-shuffle-button"'); const skip = html.indexOf('id="scramble-skip"'); assert.ok(hint >= 0 && shuffle > hint && skip > shuffle); assert.match(gameUi, /function shuffleSelected\(\)/); assert.match(gameUi, /candidate===answer/); assert.match(gameUi, /score is unchanged/); });


test('Rhapsody study references normalize whitespace and require all three sections', () => {
  const home = fs.readFileSync(path.join(root, 'www', 'home.js'), 'utf8');
  const native = fs.readFileSync(path.join(root, 'android', 'app', 'src', 'main', 'java', 'com', 'praxi', 'mobile', 'MainActivity.java'), 'utf8');
  const parser = fs.readFileSync(path.join(root, 'android', 'app', 'src', 'main', 'java', 'com', 'praxi', 'mobile', 'RhapsodyReferenceParser.java'), 'utf8');
  assert.match(home, /replace\(\/\\s\+\/g, ' '\)/);
  assert.match(home, /populated === groups\.length/);
  assert.doesNotMatch(home, /async function renderRhapsodyStudyPlan/);
  assert.match(home, /return true;[\s\S]*catch \(error\)[\s\S]*return false;/);
  assert.match(parser, /\(\?:one\|1\)/);
  assert.match(parser, /\(\?:two\|2\)/);
  assert.match(parser, /public static StudyReferences parse/);
  assert.match(parser, /public boolean isComplete/);
  assert.match(native, /references\.isComplete\(\)/);
  assert.match(native, /PraxiReceiveRhapsodyStudy/);
  assert.match(native, /"true"\.equals\(result\)/);
  assert.match(native, /rhapsodyStudyFetchedForDate = date/);
  assert.match(native, /attempt < 60/);
});

test('Rhapsody rendering only acknowledges references when every visible target exists', () => {
  const home = fs.readFileSync(path.join(root, 'www', 'home.js'), 'utf8');
  assert.match(home, /if \(plain && title && reading && button\) populated \+= 1/);
  assert.match(home, /populated === groups\.length/);
});


test('Rhapsody extraction is wired to the official native reader and all three study cards', () => {
  const html = fs.readFileSync(path.join(root, 'www', 'index.html'), 'utf8');
  const bridge = fs.readFileSync(path.join(root, 'www', 'js', 'bridge.js'), 'utf8');
  const native = fs.readFileSync(path.join(root, 'android', 'app', 'src', 'main', 'java', 'com', 'praxi', 'mobile', 'MainActivity.java'), 'utf8');
  for (const id of [
    'rhapsody-further-title', 'rhapsody-further-reading', 'rhapsody-further-open',
    'rhapsody-one-year-title', 'rhapsody-one-year-reading', 'rhapsody-one-year-open',
    'rhapsody-two-year-title', 'rhapsody-two-year-reading', 'rhapsody-two-year-open'
  ]) assert.ok(html.includes('id="' + id + '"'), 'missing Rhapsody target: ' + id);
  assert.match(bridge, /const RHAPSODY_URL = 'https:\/\/read\.rhapsodyofrealities\.org\/'/);
  assert.match(bridge, /PraxiNative\.openInAppBrowser/);
  assert.match(native, /setJavaScriptEnabled\(true\)/);
  assert.match(native, /setDomStorageEnabled\(true\)/);
  assert.match(native, /endsWith\("\.rhapsodyofrealities\.org"\)/);
  assert.match(native, /PraxiReceiveRhapsodyStudy/);
});


test('Word Scramble background music is a local original loop with independent controls', () => {
  const store = fs.readFileSync(path.join(root, 'www', 'js', 'store.js'), 'utf8');
  const settings = JSON.parse(fs.readFileSync(path.join(root, 'www', 'config', 'settings.json'), 'utf8'));
  const home = fs.readFileSync(path.join(root, 'www', 'home.js'), 'utf8');

  assert.match(gameUi, /function startScrambleMusic\(\)/);
  assert.match(gameUi, /function stopScrambleMusic\(\)/);
  assert.match(gameUi, /scrambleMusicEnabled===false/);
  assert.match(gameUi, /praxi:audio-settings-changed/);
  assert.match(gameUi, /midiFrequency/);
  assert.match(gameUi, /scrambleMusic\.melody/);
  assert.match(gameUi, /startScrambleMusic\(\);/);
  assert.match(gameUi, /stopScrambleMusic\(\);/);
  assert.match(gameUi, /settings\.scrambleSoundEnabled===false/);
  assert.match(gameUi, /ctx\.resume\(\)\.catch/);
  assert.match(gameUi, /ctx\.resume\(\)\.then\(beginPlayback\)/);
  assert.match(gameUi, /scrambleMusic\.bus\.gain\.setTargetAtTime\(\.94/);
  assert.match(gameUi, /applyScrambleAudioSettings\(settings\)/);
  assert.equal(settings.musicEnabled, true);
  assert.equal(settings.scrambleMusicEnabled, true);
  assert.equal(settings.scrambleSoundEnabled, true);
  assert.match(store, /scrambleMusicEnabled: true/);
  assert.doesNotMatch(html, /id="settings-sound-toggle"/);
  assert.doesNotMatch(html, /id="settings-music-toggle"/);
  assert.doesNotMatch(html, /settings-audio-icon-off/);
  assert.match(home, /musicEnabled/);
  assert.match(home, /savePraxiSettings\(\)/);
});

test('Word Scramble exposes independent, persistent sound and music settings', () => {
  assert.match(html, /id="scramble-sound-toggle"/);
  assert.match(html, /id="scramble-music-toggle"/);
  assert.match(html, /Sound effects/);
  assert.match(html, /Background music/);
  assert.match(gameUi, /toggleScrambleAudio\('scrambleSoundEnabled'\)/);
  assert.match(gameUi, /toggleScrambleAudio\('scrambleMusicEnabled'\)/);
  assert.match(gameUi, /syncScrambleAudioControls\(settings\)/);
  assert.match(styles, /scramble-audio-toggle/);
});

test('Rhapsody Read Now stays inside Praxi and uses the official native WebView', () => {
  const bridge = fs.readFileSync(path.join(root, 'www', 'js', 'bridge.js'), 'utf8');
  assert.match(bridge, /openReader\(RHAPSODY_URL, 'Rhapsody of Realities', 'rhapsody'\)/);
  assert.match(bridge, /\(kind === 'prayathon' \|\| kind === 'rhapsody'\)/);
  assert.match(bridge, /PraxiNative\.openInAppBrowser/);
  assert.doesNotMatch(bridge, /function openDevotional\(\)[\s\S]{0,500}loadDevotional\(devoLang\)/);
});


test('Word Scramble has a dedicated themed achievement page with locked and unlocked states', () => {
  for (const id of ['scramble-open-achievements', 'scramble-achievements', 'scramble-achievements-back', 'scramble-achievement-list']) {
    assert.ok(html.includes('id="' + id + '"'), 'missing achievement UI: ' + id);
  }
  for (const name of ['Wordsmith', 'Quick Thinker', 'Sharp Mind', 'Flawless Vocabulary', 'Master of Words']) {
    assert.ok(gameUi.includes(name), 'missing game achievement: ' + name);
  }
  assert.match(gameUi, /scramble-achievement-card/);
  assert.match(gameUi, /is-unlocked/);
  assert.match(gameUi, /is-locked/);
  assert.match(styles, /scramble-achievement-card/);
  for (const theme of ['midnight', 'meadow', 'sunrise', 'violet']) {
    assert.ok(styles.includes('#page-word-scramble[data-board-theme="' + theme + '"]'));
  }
  assert.match(gameUi, /wordScrambleTheme/);
});

test('Arcade coin balance is shared and Word Scramble rewards completed difficulty rounds', () => {
  assert.ok(html.includes('id="arcade-coin-balance"'));
  assert.ok(html.includes('id="scramble-coin-balance"'));
  assert.ok(html.includes('id="scramble-coin-reward"'));
  assert.match(gameUi, /COIN_REWARDS=\{easy:10,medium:20,hard:35\}/);
  assert.match(gameUi, /awardArcadeCoins\(reward/);
  const store = fs.readFileSync(path.join(root, 'www', 'js', 'store.js'), 'utf8');
  assert.match(store, /function awardArcadeCoins\(/);
  assert.match(store, /function getWordScrambleProgress\(/);
  assert.match(store, /coinsEarned/);
  assert.match(store, /coinHistory/);
  assert.match(store, /coinsByGame/);
});

test('Word Scramble menu follows the active theme and uses icon-only controls', () => {
  assert.match(html, /id="scramble-menu-settings"[^>]*aria-label="Settings"/);
  assert.match(html, /id="scramble-open-achievements"[^>]*aria-label="Achievements"/);
  assert.match(html, /scramble-menu-button-icon[^]*?<svg viewBox="0 0 24 24">/);
  assert.doesNotMatch(html, /scramble-menu-button-icon[^<]*[⚙🏅]/);
  assert.match(styles, /\.scramble-menu\{[^}]*var\(--ws-panel2\)[^}]*var\(--ws-bg\)/);
  assert.match(styles, /\.scramble-menu-play\{[^}]*var\(--ws-accent\)/);
});

test('Word Scramble achievements are expanded and rewards require an explicit claim', () => {
  assert.match(gameUi, /id:'crosswordScholar'/);
  assert.match(gameUi, /id:'hardcoreSolver'/);
  assert.match(gameUi, /id:'flawlessStreak'/);
  assert.match(gameUi, /function claimScrambleAchievement\(id\)/);
  assert.match(gameUi, /claimedAchievements/);
  assert.match(gameUi, /awardArcadeCoins\(item\.reward,'Word Scramble achievement:/);
  assert.match(gameUi, /data-claim-scramble/);
});

test('Word Scramble asks to save an active game before returning to its menu', () => {
  assert.match(gameUi, /function back\(\)\{var menu=\$\('scramble-menu'\),play=\$\('scramble-play'\),menuVisible=menu&&!menu\.hidden,playVisible=play&&!play\.hidden,activeRound=/);
  assert.match(gameUi, /Would you like to save your current Word Scramble game before leaving\?/);
  assert.match(gameUi, /saveCurrentScrambleGame\(\)/);
  assert.match(gameUi, /clearSavedScrambleGame\(\)/);
  assert.match(gameUi, /showScrambleScreen\('scramble-menu'\)/);
  assert.match(gameUi, /goTo\('games'\)/);
  assert.match(gameUi, /A saved Word Scramble game was found\. Would you like to continue where you left off\?/);
});
