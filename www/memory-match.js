/* PRAXI ARCADE: Memory Match */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var CORE = window.PraxiMemoryMatchCore;
  var difficulty = 'easy';
  var deck = [];
  var firstCard = null;
  var secondCard = null;
  var moves = 0;
  var pairsFound = 0;
  var elapsedSeconds = 0;
  var timer = null;
  var mismatchTimer = null;
  var boardLocked = false;
  var roundStarted = false;
  var roundFinished = false;

  var DIFFICULTIES = {
    easy: { pairs: 4, label: 'Easy' },
    medium: { pairs: 6, label: 'Medium' },
    hard: { pairs: 8, label: 'Hard' }
  };

  // All artwork in this collection is supplied in www/assets.
  // A fresh subset is selected for each board, so the same small deck
  // is not repeated every time the player opens Memory Match.
  var MEMORY_IMAGES = [
    { id: 'rhapsody-main', label: 'Rhapsody of Realities', src: 'assets/Rhapsody.jpg' },
    { id: 'rhapsody-early-readers', label: 'Rhapsody Early Readers', src: 'assets/Rhapsody%20early%20readers.jpeg' },
    { id: 'rhapsody-kids', label: 'Rhapsody for Kids', src: 'assets/Rhapsody%20kids.jpeg' },
    { id: 'rhapsody-logo', label: 'Rhapsody of Realities logo', src: 'assets/ROR%20LOGO.png' },
    { id: 'healing-nations', label: 'Healing to the Nations', src: 'assets/Healing%20to%20the%20Nations.jpeg' },
    { id: 'healing-kids', label: 'Healing to the Nations for Kids', src: 'assets/Healing%20to%20the%20nations%20kids.jpeg' },
    { id: 'pastor-chris', label: 'Pastor Chris', src: 'assets/Pastorchris.jpg' },
    { id: 'loveworld-logo', label: 'LoveWorld logo', src: 'assets/Loveworld%20logo.png' },
    { id: 'loveworld-uk', label: 'LoveWorld UK', src: 'assets/Loveworld%20Uk.png' },
    { id: 'loveworld-satellite', label: 'LoveWorld Satellite', src: 'assets/loveworld%20sat.png' },
    { id: 'loveworld-tv', label: 'LoveWorld TV Ministry', src: 'assets/loveworld%20tv%20ministry.png' },
    { id: 'loveworld-usa', label: 'LoveWorld USA', src: 'assets/loveworld%20usa.png' },
    { id: 'loveworld-xp', label: 'LoveWorld XP', src: 'assets/loveworld%20xp.png' },
    { id: 'power-of-mind', label: 'The Power of Your Mind', src: 'assets/power%20of%20your%20mind.jpg' },
    { id: 'power-of-mind-revised', label: 'The Power of Your Mind, Revised Edition', src: 'assets/the-power-of-your-mindrevised-edition-1793377697.jpg' },
    { id: 'prayathon', label: 'Prayathon', src: 'assets/Prayathon%20Logo.png' },
    { id: 'inshot-feature', label: 'LoveWorld collection artwork', src: 'assets/InShot_20261221_215139755.png' }
  ];

  function goTo(name) {
    if (typeof window.PraxiNav === 'function') window.PraxiNav(name);
    else {
      document.querySelectorAll('.app-page').forEach(function (page) { page.classList.remove('active'); });
      var page = $('page-' + name);
      if (page) page.classList.add('active');
    }
  }

  function setGamesNav() {
    document.querySelectorAll('.nav-item').forEach(function (button) {
      var label = button.querySelector('span:last-child');
      button.classList.toggle('active', !!label && label.textContent.trim() === 'Games');
    });
  }

  function getStats() {
    try { return window.PraxiStore.getArcadeStats(); }
    catch (error) { return { coins: 0, memoryMatch: { boardsCompleted: 0, levelsCompleted: {}, bestMoves: {} } }; }
  }

  function getProgress() {
    try { return window.PraxiStore.getMemoryMatchProgress(); }
    catch (error) { return { boardsCompleted: 0, totalMoves: 0, levelsCompleted: {}, bestMoves: {} }; }
  }

  function updateWallet() {
    var balance = Number(getStats().coins || 0).toLocaleString();
    ['arcade-coin-balance', 'scramble-coin-balance', 'memory-match-coin-balance'].forEach(function (id) {
      var element = $(id);
      if (element) element.textContent = balance;
    });
  }

  function updateArcadeCard() {
    var element = $('arcade-memory-best');
    if (!element) return;
    var progress = getProgress();
    element.textContent = progress.boardsCompleted
      ? progress.boardsCompleted + ' board' + (progress.boardsCompleted === 1 ? '' : 's') + ' completed'
      : 'No boards completed yet';
  }

  function updateRewardPreview() {
    var element = $('memory-match-reward-preview');
    if (!element || !CORE) return;
    element.textContent = 'Complete a ' + DIFFICULTIES[difficulty].label + ' board to earn ' + CORE.rewardForDifficulty(difficulty) + ' coins.';
  }

  function updateStats() {
    var movesElement = $('memory-match-moves');
    var pairsElement = $('memory-match-pairs');
    var timeElement = $('memory-match-time');
    var progressElement = $('memory-match-progress-fill');
    var totalPairs = DIFFICULTIES[difficulty].pairs;
    if (movesElement) movesElement.textContent = String(moves);
    if (pairsElement) pairsElement.textContent = pairsFound + ' / ' + totalPairs;
    if (timeElement && CORE) timeElement.textContent = CORE.formatTime(elapsedSeconds);
    if (progressElement) progressElement.style.width = (pairsFound / totalPairs * 100) + '%';
  }

  function startTimer() {
    if (timer || roundStarted) return;
    roundStarted = true;
    timer = window.setInterval(function () {
      elapsedSeconds += 1;
      var element = $('memory-match-time');
      if (element && CORE) element.textContent = CORE.formatTime(elapsedSeconds);
    }, 1000);
  }

  function stopTimer() {
    if (timer) window.clearInterval(timer);
    timer = null;
    if (mismatchTimer) window.clearTimeout(mismatchTimer);
    mismatchTimer = null;
  }

  function makeCard(cardData, index) {
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'memory-match-card';
    button.dataset.cardId = cardData.id;
    button.dataset.pairId = cardData.pairId;
    button.setAttribute('aria-label', 'Face-down memory card ' + (index + 1));
    button.setAttribute('aria-pressed', 'false');

    var inner = document.createElement('span');
    inner.className = 'memory-match-card-inner';

    var back = document.createElement('span');
    back.className = 'memory-match-card-face memory-match-card-back';
    back.setAttribute('aria-hidden', 'true');
    var emblem = document.createElement('span');
    emblem.textContent = 'P';
    back.appendChild(emblem);

    var front = document.createElement('span');
    front.className = 'memory-match-card-face memory-match-card-front';
    var image = document.createElement('img');
    image.src = cardData.image.src;
    image.alt = cardData.image.label;
    image.loading = 'eager';
    image.decoding = 'async';
    image.draggable = false;
    front.appendChild(image);

    inner.appendChild(back);
    inner.appendChild(front);
    button.appendChild(inner);
    button.addEventListener('click', function () { flipCard(button, cardData); });
    return button;
  }

  function renderBoard() {
    var board = $('memory-match-board');
    if (!board) return;
    board.innerHTML = '';
    deck.forEach(function (card, index) {
      board.appendChild(makeCard(card, index));
    });
  }

  function setMessage(message) {
    var element = $('memory-match-message');
    if (element) element.textContent = message;
  }

  function clearSelection() {
    firstCard = null;
    secondCard = null;
  }

  function flipCard(button, cardData) {
    if (boardLocked || roundFinished || button.classList.contains('is-flipped') || button.classList.contains('is-matched')) return;
    startTimer();
    button.classList.add('is-flipped');
    button.setAttribute('aria-pressed', 'true');
    button.setAttribute('aria-label', 'Revealed card: ' + cardData.image.label);

    if (!firstCard) {
      firstCard = { button: button, data: cardData };
      setMessage('Find the picture that matches this one.');
      return;
    }

    secondCard = { button: button, data: cardData };
    moves += 1;
    updateStats();

    if (CORE.isMatch(firstCard.data, secondCard.data)) {
      firstCard.button.classList.add('is-matched');
      secondCard.button.classList.add('is-matched');
      firstCard.button.disabled = true;
      secondCard.button.disabled = true;
      pairsFound += 1;
      clearSelection();
      updateStats();
      if (pairsFound === DIFFICULTIES[difficulty].pairs) {
        window.setTimeout(finishRound, 420);
      } else {
        setMessage('A match! ' + (DIFFICULTIES[difficulty].pairs - pairsFound) + ' pair' + (DIFFICULTIES[difficulty].pairs - pairsFound === 1 ? '' : 's') + ' left.');
      }
      return;
    }

    boardLocked = true;
    setMessage('Not a match. Take another look and remember the pictures.');
    mismatchTimer = window.setTimeout(function () {
      if (firstCard) {
        firstCard.button.classList.remove('is-flipped');
        firstCard.button.setAttribute('aria-pressed', 'false');
        firstCard.button.setAttribute('aria-label', 'Face-down memory card');
      }
      if (secondCard) {
        secondCard.button.classList.remove('is-flipped');
        secondCard.button.setAttribute('aria-pressed', 'false');
        secondCard.button.setAttribute('aria-label', 'Face-down memory card');
      }
      clearSelection();
      boardLocked = false;
      mismatchTimer = null;
      setMessage('Try another pair.');
    }, 850);
  }

  function startRound() {
    if (!CORE) return;
    stopTimer();
    difficulty = DIFFICULTIES[difficulty] ? difficulty : 'easy';
    var created = CORE.createDeck(MEMORY_IMAGES, DIFFICULTIES[difficulty].pairs);
    deck = created.cards;
    firstCard = null;
    secondCard = null;
    moves = 0;
    pairsFound = 0;
    elapsedSeconds = 0;
    boardLocked = false;
    roundStarted = false;
    roundFinished = false;
    $('memory-match-setup').hidden = true;
    $('memory-match-results').hidden = true;
    $('memory-match-play').hidden = false;
    setMessage('Find your first pair.');
    updateStats();
    renderBoard();
  }

  function finishRound() {
    if (roundFinished) return;
    roundFinished = true;
    stopTimer();
    var progress = getProgress();
    var levels = Object.assign({ easy: 0, medium: 0, hard: 0 }, progress.levelsCompleted || {});
    var best = Object.assign({ easy: 0, medium: 0, hard: 0 }, progress.bestMoves || {});
    levels[difficulty] = (levels[difficulty] || 0) + 1;
    best[difficulty] = best[difficulty] ? Math.min(best[difficulty], moves) : moves;
    var completed = (progress.boardsCompleted || 0) + 1;
    var totalMoves = (progress.totalMoves || 0) + moves;
    try {
      window.PraxiStore.saveMemoryMatchProgress({
        boardsCompleted: completed,
        totalMoves: totalMoves,
        levelsCompleted: levels,
        bestMoves: best,
        lastPlayedAt: Date.now()
      });
    } catch (error) {}

    var reward = CORE.rewardForDifficulty(difficulty);
    try {
      window.PraxiStore.awardArcadeCoins(reward, 'Memory Match board completed', {
        game: 'memoryMatch',
        difficulty: difficulty,
        pairs: DIFFICULTIES[difficulty].pairs,
        moves: moves
      });
    } catch (error) {}

    var bestMoves = best[difficulty] || moves;
    $('memory-match-play').hidden = true;
    $('memory-match-results').hidden = false;
    $('memory-match-result-title').textContent = moves === DIFFICULTIES[difficulty].pairs ? 'Perfect memory!' : 'All pairs found!';
    $('memory-match-result-moves').textContent = String(moves);
    $('memory-match-result-time').textContent = CORE.formatTime(elapsedSeconds);
    $('memory-match-result-best').textContent = String(bestMoves);
    $('memory-match-coin-reward').textContent = '🪙 +' + reward + ' Arcade coins earned';
    updateWallet();
    updateArcadeCard();
  }

  function openGame() {
    stopTimer();
    document.body.classList.add('memory-match-immersive');
    goTo('memory-match');
    setGamesNav();
    $('memory-match-setup').hidden = false;
    $('memory-match-play').hidden = true;
    $('memory-match-results').hidden = true;
    updateWallet();
    updateArcadeCard();
    updateRewardPreview();
  }

  function exitGame() {
    stopTimer();
    document.body.classList.remove('memory-match-immersive');
    goTo('games');
    setGamesNav();
    updateWallet();
    updateArcadeCard();
  }

  function boot() {
    if (!$('page-memory-match') || !$('start-memory-match')) return;
    $('start-memory-match').addEventListener('click', openGame);
    $('memory-match-back').addEventListener('click', exitGame);
    $('memory-match-exit').addEventListener('click', exitGame);
    $('memory-match-begin').addEventListener('click', startRound);
    $('memory-match-restart').addEventListener('click', startRound);
    $('memory-match-replay').addEventListener('click', startRound);

    document.querySelectorAll('[data-memory-difficulty]').forEach(function (button) {
      button.addEventListener('click', function () {
        difficulty = button.dataset.memoryDifficulty;
        document.querySelectorAll('[data-memory-difficulty]').forEach(function (option) {
          var selected = option === button;
          option.classList.toggle('is-selected', selected);
          option.setAttribute('aria-pressed', String(selected));
        });
        updateRewardPreview();
      });
    });

    if (window.PraxiStore && window.PraxiStore.ready) {
      window.PraxiStore.ready().then(function () {
        updateWallet();
        updateArcadeCard();
      }).catch(function () {
        updateWallet();
      });
    } else {
      updateWallet();
      updateArcadeCard();
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
