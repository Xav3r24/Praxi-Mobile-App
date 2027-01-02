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
  var memorySettings = { sound: true, music: true, difficulty: 'easy' };
  var musicTimer = null;
  var dealTimers = [];
  var achievementDefinitions = [
    { id: 'keen-observer', name: 'Keen Observer', requirement: 'Complete your first matching board.', reward: 5 },
    { id: 'picture-perfect', name: 'Picture Perfect', requirement: 'Complete a board without a single mismatch.', reward: 15 },
    { id: 'sharp-recall', name: 'Sharp Recall', requirement: 'Complete a board in 12 moves or fewer.', reward: 10 },
    { id: 'memory-master', name: 'Memory Master', requirement: 'Complete a Hard board.', reward: 15 },
    { id: 'collection-complete', name: 'Collection Complete', requirement: 'Match every pair in a board.', reward: 5 },
    { id: 'speed-recall', name: 'Speed Recall', requirement: 'Complete an Easy board in 45 seconds or less.', reward: 20 },
    { id: 'rapid-recall', name: 'Rapid Recall', requirement: 'Complete a Medium board in 90 seconds or less.', reward: 25 },
    { id: 'hard-sprint', name: 'Hard Sprint', requirement: 'Complete a Hard board in two minutes or less.', reward: 35 },
    { id: 'efficient-memory', name: 'Efficient Memory', requirement: 'Complete a Hard board in 10 moves or fewer.', reward: 40 },
    { id: 'flawless-hard', name: 'Flawless Strategist', requirement: 'Complete a Hard board without a single mismatch.', reward: 60 },
    { id: 'expert-recall', name: 'Expert Recall', requirement: 'Complete an Expert board.', reward: 50 },
    { id: 'master-memory', name: 'Master Memory', requirement: 'Complete a Master board.', reward: 75 },
    { id: 'flawless-expert', name: 'Flawless Expert', requirement: 'Complete an Expert board without a single mismatch.', reward: 90 },
    { id: 'flawless-master', name: 'Flawless Master', requirement: 'Complete a Master board without a single mismatch.', reward: 120 },
    { id: 'master-streak', name: 'Master Streak', requirement: 'Complete five Master boards.', reward: 150 },
    { id: 'memory-marathon', name: 'Memory Marathon', requirement: 'Complete 10 boards across any difficulty.', reward: 25 },
    { id: 'memory-veteran', name: 'Memory Veteran', requirement: 'Complete 25 boards across any difficulty.', reward: 50 },
    { id: 'memory-legend', name: 'Memory Legend', requirement: 'Complete 50 boards across any difficulty.', reward: 100 },
    { id: 'grand-master', name: 'Grand Master', requirement: 'Complete 10 Hard boards.', reward: 100 },
    { id: 'five-hundred', name: 'Five Hundred', requirement: 'Make 500 moves across completed boards.', reward: 75 }
  ];

  var DIFFICULTIES = {
    easy: { pairs: 4, label: 'Easy' },
    medium: { pairs: 6, label: 'Medium' },
    hard: { pairs: 8, label: 'Hard' },
    expert: { pairs: 10, label: 'Expert' },
    master: { pairs: 12, label: 'Master' }
  };

  // All artwork in this collection is supplied in www/assets.
  // A fresh subset is selected for each board, so the same small deck
  // is not repeated every time the player opens Memory Match.
  var MEMORY_IMAGES = [
    { id: 'rhapsody-main', label: 'Rhapsody of Realities', src: 'assets/games/memory-match/images/Rhapsody.jpg' },
    { id: 'rhapsody-early-readers', label: 'Rhapsody Early Readers', src: 'assets/games/memory-match/images/Rhapsody%20early%20readers.jpeg' },
    { id: 'rhapsody-kids', label: 'Rhapsody for Kids', src: 'assets/games/memory-match/images/Rhapsody%20kids.jpeg' },
    { id: 'rhapsody-logo', label: 'Rhapsody of Realities logo', src: 'assets/games/memory-match/images/ROR%20LOGO.png' },
    { id: 'healing-nations', label: 'Healing to the Nations', src: 'assets/games/memory-match/images/Healing%20to%20the%20Nations.jpeg' },
    { id: 'healing-kids', label: 'Healing to the Nations for Kids', src: 'assets/games/memory-match/images/Healing%20to%20the%20nations%20kids.jpeg' },
    { id: 'pastor-chris', label: 'Pastor Chris', src: 'assets/games/memory-match/images/Pastorchris.jpg' },
    { id: 'loveworld-logo', label: 'LoveWorld logo', src: 'assets/games/memory-match/images/Loveworld%20logo.png' },
    { id: 'loveworld-uk', label: 'LoveWorld UK', src: 'assets/games/memory-match/images/Loveworld%20Uk.png' },
    { id: 'loveworld-satellite', label: 'LoveWorld Satellite', src: 'assets/games/memory-match/images/loveworld%20sat.png' },
    { id: 'loveworld-tv', label: 'LoveWorld TV Ministry', src: 'assets/games/memory-match/images/loveworld%20tv%20ministry.png' },
    { id: 'loveworld-usa', label: 'LoveWorld USA', src: 'assets/games/memory-match/images/loveworld%20usa.png' },
    { id: 'loveworld-xp', label: 'LoveWorld XP', src: 'assets/games/memory-match/images/loveworld%20xp.png' },
    { id: 'power-of-mind', label: 'The Power of Your Mind', src: 'assets/games/memory-match/images/power%20of%20your%20mind.jpg' },
    { id: 'power-of-mind-revised', label: 'The Power of Your Mind, Revised Edition', src: 'assets/games/memory-match/images/the-power-of-your-mindrevised-edition-1793377697.jpg' },
    { id: 'prayathon', label: 'Prayathon', src: 'assets/games/memory-match/images/Prayathon%20Logo.png' },
    { id: 'inshot-feature', label: 'LoveWorld collection artwork', src: 'assets/games/memory-match/images/InShot_20261221_215139755.png' }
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

  function getMemorySettings() { try { memorySettings = Object.assign(memorySettings, JSON.parse(localStorage.getItem('praxiMemoryMatchSettings') || '{}')); } catch(e) {} return memorySettings; }
  function saveMemorySettings() { try { localStorage.setItem('praxiMemoryMatchSettings', JSON.stringify(memorySettings)); } catch(e) {} }
  function audioContext() { var C=window.AudioContext||window.webkitAudioContext;if(!C)return null;if(!audioContext.ctx)audioContext.ctx=new C();if(audioContext.ctx.state==='suspended')audioContext.ctx.resume().catch(function(){});return audioContext.ctx; }
  function tone(notes,type,duration,peak,spacing) { if(!memorySettings.sound)return;try{var ctx=audioContext();if(!ctx)return;var now=ctx.currentTime;notes.forEach(function(freq,i){var o=ctx.createOscillator(),g=ctx.createGain(),at=now+i*spacing;o.type=type;o.frequency.setValueAtTime(freq,at);g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(peak,at+.012);g.gain.exponentialRampToValueAtTime(.0001,at+duration);o.connect(g);g.connect(ctx.destination);o.start(at);o.stop(at+duration+.02);});}catch(e){} }
  function playMatchSound(){tone([659.25,783.99,987.77],'sine',.2,.045,.085);}
  function playFlipSound(){tone([540,410],'triangle',.075,.045,.018);}
  function playDealSound(){tone([620],'triangle',.09,.035,0);}
  function stopMusic(){if(musicTimer)window.clearInterval(musicTimer);musicTimer=null;}
  function startMusic(){stopMusic();if(!memorySettings.music)return;var ctx=audioContext();if(!ctx)return;
    var melody=[72,76,79,76,74,77,81,77,71,74,79,74,72,76,79,83,81,79,76,74,72,76,79,84,83,79,76,74,71,74,79,76];
    var bass=[48,43,45,41],chords=[[60,64,67],[55,59,62],[57,60,64],[53,57,60]],step=0;
    function note(freq,at,duration,peak,type){var o=ctx.createOscillator(),gain=ctx.createGain();o.type=type||'triangle';o.frequency.setValueAtTime(freq,at);gain.gain.setValueAtTime(.0001,at);gain.gain.exponentialRampToValueAtTime(peak,at+.018);gain.gain.exponentialRampToValueAtTime(.0001,at+duration);o.connect(gain);gain.connect(ctx.destination);o.start(at);o.stop(at+duration+.025);}
    function begin(){if(!memorySettings.music)return;musicTimer=window.setInterval(function(){if(!memorySettings.music||document.hidden)return;var at=ctx.currentTime,index=step%32,bar=Math.floor(index/8),beat=index%8;
      note(440*Math.pow(2,(melody[index]-69)/12),at,.31,.032,'triangle');
      if(beat===0||beat===4)note(440*Math.pow(2,(bass[bar]-69)/12),at,.58,.025,'sine');
      if(beat===0||beat===2||beat===4||beat===6){var chord=chords[bar];note(440*Math.pow(2,(chord[(beat/2)%3]-69)/12),at+.035,.38,.012,'sine');}
      step++;
    },310);}
    if(ctx.state==='suspended')ctx.resume().then(begin).catch(function(){});else begin();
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

  var MEMORY_MATCH_SAVE_KEY = 'praxi.memoryMatch.savedGame';

  function readSavedMemoryMatchGame() {
    try {
      var saved = JSON.parse(localStorage.getItem(MEMORY_MATCH_SAVE_KEY) || 'null');
      return saved && saved.version === 1 && Array.isArray(saved.deck) && saved.deck.length
        && DIFFICULTIES[saved.difficulty] ? saved : null;
    } catch (error) { return null; }
  }

  function clearSavedMemoryMatchGame() {
    try { localStorage.removeItem(MEMORY_MATCH_SAVE_KEY); } catch (error) {}
  }

  function saveCurrentMemoryMatchGame() {
    if (!deck.length || roundFinished) return false;
    if (mismatchTimer && firstCard && secondCard) {
      window.clearTimeout(mismatchTimer);
      mismatchTimer = null;
      firstCard.data.flipped = false;
      secondCard.data.flipped = false;
      firstCard.button.classList.remove('is-flipped');
      secondCard.button.classList.remove('is-flipped');
      firstCard.button.setAttribute('aria-pressed', 'false');
      secondCard.button.setAttribute('aria-pressed', 'false');
      clearSelection();
      boardLocked = false;
    }
    stopTimer();
    var page = $('page-memory-match');
    try {
      localStorage.setItem(MEMORY_MATCH_SAVE_KEY, JSON.stringify({
        version: 1,
        difficulty: difficulty,
        deck: deck,
        moves: moves,
        pairsFound: pairsFound,
        elapsedSeconds: elapsedSeconds,
        roundStarted: roundStarted,
        firstCardId: firstCard && firstCard.data ? firstCard.data.id : null,
        theme: page && page.dataset.boardTheme ? page.dataset.boardTheme : 'aurora'
      }));
      return true;
    } catch (error) { return false; }
  }

  function restoreMemoryMatchGame(saved) {
    if (!saved || !Array.isArray(saved.deck) || !saved.deck.length) return false;
    stopTimer();
    stopMusic();
    difficulty = DIFFICULTIES[saved.difficulty] ? saved.difficulty : 'easy';
    memorySettings.difficulty = difficulty;
    deck = saved.deck;
    moves = Math.max(0, Number(saved.moves) || 0);
    pairsFound = Math.max(0, Number(saved.pairsFound) || 0);
    elapsedSeconds = Math.max(0, Number(saved.elapsedSeconds) || 0);
    firstCard = null;
    secondCard = null;
    boardLocked = false;
    roundStarted = false;
    roundFinished = false;
    var page = $('page-memory-match');
    if (page) page.dataset.boardTheme = saved.theme || 'aurora';
    showScreen('memory-match-play');
    updateStats();
    renderBoard();
    if (saved.firstCardId) {
      var index = deck.findIndex(function (card) { return String(card.id) === String(saved.firstCardId); });
      if (index >= 0 && deck[index].flipped && !deck[index].matched) {
        firstCard = { button: $('memory-match-board').children[index], data: deck[index] };
      }
    }
    if (saved.roundStarted) startTimer();
    startMusic();
    return true;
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
    timer = null; dealTimers.forEach(window.clearTimeout); dealTimers=[];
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

  function renderBoard() { var board=$('memory-match-board');if(!board)return;board.innerHTML='';dealTimers.forEach(window.clearTimeout);dealTimers=[];deck.forEach(function(card,index){var el=makeCard(card,index);if(card.matched){el.classList.add('is-flipped','is-matched');el.disabled=true;el.setAttribute('aria-pressed','true');el.setAttribute('aria-label','Matched card: '+card.image.label);}else if(card.flipped){el.classList.add('is-flipped');el.setAttribute('aria-pressed','true');el.setAttribute('aria-label','Revealed card: '+card.image.label);}board.appendChild(el);dealTimers.push(window.setTimeout(function(){el.classList.add('is-dealt');playDealSound();},index*58));}); }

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
    cardData.flipped = true;
    playFlipSound();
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
      playMatchSound();
      firstCard.data.matched = true;
      secondCard.data.matched = true;
      firstCard.data.flipped = true;
      secondCard.data.flipped = true;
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
        firstCard.data.flipped = false;
        firstCard.button.classList.remove('is-flipped');
        firstCard.button.setAttribute('aria-pressed', 'false');
        firstCard.button.setAttribute('aria-label', 'Face-down memory card');
      }
      if (secondCard) {
        secondCard.data.flipped = false;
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
    clearSavedMemoryMatchGame();
    // Prime/resume Web Audio directly from the Play gesture. This keeps card
    // effects available even when background music is disabled.
    audioContext();
    stopMusic();
    stopTimer();
    difficulty = DIFFICULTIES[difficulty] ? difficulty : 'easy';
    var themes = ['aurora','citrus','berry','ocean'];
    var theme = themes[Math.floor(Math.random() * themes.length)];
    var page = $('page-memory-match'); if (page) page.dataset.boardTheme = theme;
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
    showScreen('memory-match-play');
    setMessage('Find your first pair.');
    updateStats(); startMusic();
    renderBoard();
  }

  function finishRound() {
    if (roundFinished) return;
    clearSavedMemoryMatchGame();
    roundFinished = true;
    stopTimer();
    var progress = getProgress();
    var levels = Object.assign({ easy: 0, medium: 0, hard: 0, expert: 0, master: 0 }, progress.levelsCompleted || {});
    var best = Object.assign({ easy: 0, medium: 0, hard: 0, expert: 0, master: 0 }, progress.bestMoves || {});
    var bestTime = Object.assign({ easy: 0, medium: 0, hard: 0, expert: 0, master: 0 }, progress.bestTime || {});
    levels[difficulty] = (levels[difficulty] || 0) + 1;
    best[difficulty] = best[difficulty] ? Math.min(best[difficulty], moves) : moves;
    bestTime[difficulty] = bestTime[difficulty] ? Math.min(bestTime[difficulty], elapsedSeconds) : elapsedSeconds;
    var completed = (progress.boardsCompleted || 0) + 1;
    var achievements = Object.assign({}, progress.achievements || {});
    achievements['keen-observer'] = true;
    if (moves === DIFFICULTIES[difficulty].pairs) achievements['picture-perfect'] = true;
    if (moves <= 12) achievements['sharp-recall'] = true;
    if (difficulty === 'hard') achievements['memory-master'] = true;
    achievements['collection-complete'] = true;
    if (difficulty === 'easy' && elapsedSeconds <= 45) achievements['speed-recall'] = true;
    if (difficulty === 'medium' && elapsedSeconds <= 90) achievements['rapid-recall'] = true;
    if (difficulty === 'hard' && elapsedSeconds <= 120) achievements['hard-sprint'] = true;
    if (difficulty === 'hard' && moves <= 10) achievements['efficient-memory'] = true;
    if (difficulty === 'hard' && moves === DIFFICULTIES.hard.pairs) achievements['flawless-hard'] = true;
    if (difficulty === 'expert') achievements['expert-recall'] = true;
    if (difficulty === 'master') achievements['master-memory'] = true;
    if (difficulty === 'expert' && moves === DIFFICULTIES.expert.pairs) achievements['flawless-expert'] = true;
    if (difficulty === 'master' && moves === DIFFICULTIES.master.pairs) achievements['flawless-master'] = true;
    if (levels.master >= 5) achievements['master-streak'] = true;
    if (completed >= 10) achievements['memory-marathon'] = true;
    if (completed >= 25) achievements['memory-veteran'] = true;
    if (completed >= 50) achievements['memory-legend'] = true;
    if (levels.hard >= 10) achievements['grand-master'] = true;
    var totalMoves = (progress.totalMoves || 0) + moves;
    if (totalMoves >= 500) achievements['five-hundred'] = true;
    try {
      window.PraxiStore.saveMemoryMatchProgress({
        boardsCompleted: completed,
        totalMoves: totalMoves,
        levelsCompleted: levels,
        bestMoves: best,
        bestTime: bestTime,
        achievements: achievements,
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
    showScreen('memory-match-results');
    var perfectBoard = moves === DIFFICULTIES[difficulty].pairs;
    $('memory-match-result-title').textContent = perfectBoard ? 'Flawless! What a memory!' : moves <= 12 ? 'Wow! A truly retentive memory!' : 'What a memory!';
    var resultIntro = $('memory-match-results-intro');
    if (resultIntro) resultIntro.textContent = perfectBoard
      ? 'You found every pair without a single mismatch. You truly have a retentive memory!'
      : moves <= 12
        ? 'Impressive recall! You have a remarkably retentive memory. Keep that brilliant mind sharp!'
        : 'Every pair found! Keep exercising that sound mind and strengthening your retentive memory.';
    $('memory-match-result-moves').textContent = String(moves);
    $('memory-match-result-time').textContent = CORE.formatTime(elapsedSeconds);
    $('memory-match-result-best').textContent = String(bestMoves);
    $('memory-match-coin-reward').textContent = '🪙 +' + reward + ' Arcade coins earned';
    updateWallet();
    updateArcadeCard();
  }

  function showScreen(id){['memory-match-menu','memory-match-settings','memory-match-achievements','memory-match-setup','memory-match-play','memory-match-results'].forEach(function(k){var e=$(k);if(e)e.hidden=k!==id;});}
  function showMemoryRewardToast(amount,label){
    var toast=$('arcade-reward-toast');
    if(!toast){toast=document.createElement('div');toast.id='arcade-reward-toast';toast.className='arcade-reward-toast';toast.setAttribute('role','status');toast.setAttribute('aria-live','polite');document.body.appendChild(toast);}
    toast.textContent='✓ '+label+' · +'+amount+' Arcade coins';toast.classList.add('is-visible');
    if(showMemoryRewardToast.timer)window.clearTimeout(showMemoryRewardToast.timer);
    showMemoryRewardToast.timer=window.setTimeout(function(){toast.classList.remove('is-visible');},2600);
  }
  function claimMemoryAchievement(id){
    var item=achievementDefinitions.find(function(entry){return entry.id===id;});
    var progress=getProgress(),earned=Object.assign({},progress.achievements||{}),claimed=Object.assign({},progress.claimedAchievements||{});
    if(!item||!earned[id]||claimed[id])return;
    claimed[id]=true;
    window.PraxiStore.saveMemoryMatchProgress({claimedAchievements:claimed});
    try{window.PraxiStore.awardArcadeCoins(item.reward,'Memory Match achievement: '+item.name,{game:'memoryMatch',achievement:id});}catch(error){}
    updateWallet();renderAchievements();showMemoryRewardToast(item.reward,item.name+' claimed');
  }
  function renderAchievements(){
    var host=$('memory-match-achievement-list');if(!host)return;
    var progress=getProgress(),unlocked=progress.achievements||{},claimed=progress.claimedAchievements||{};
    var count=achievementDefinitions.filter(function(item){return!!unlocked[item.id];}).length;
    host.innerHTML='<div class="memory-match-achievements-summary"><strong>'+count+' of '+achievementDefinitions.length+' unlocked</strong><p>Claim each completed challenge to add its coins to your Arcade wallet.</p></div>'+achievementDefinitions.map(function(item){
      var earned=!!unlocked[item.id],paid=!!claimed[item.id];
      return '<article class="memory-match-achievement '+(earned?'is-unlocked':'is-locked')+(paid?' is-claimed':'')+'"><div class="memory-match-achievement-copy"><strong>'+item.name+'</strong><p>'+item.requirement+'</p><span>'+(paid?'Claimed':earned?'Unlocked · ready to claim':'Locked')+'</span></div><div class="memory-match-achievement-actions">'+(earned&&!paid?'<button class="memory-match-achievement-claim" type="button" data-claim-memory="'+item.id+'">Claim · '+item.reward+' 🪙</button>':'')+'<span class="memory-match-achievement-mark" aria-label="'+(paid?'Claimed':earned?'Unlocked':'Locked')+'">'+(paid?'✓':earned?'★':'⌑')+'</span></div></article>';
    }).join('');
  }
  function updateSettingsUI(){[['memory-match-sound-toggle',memorySettings.sound],['memory-match-music-toggle',memorySettings.music]].forEach(function(p){var e=$(p[0]);if(e){e.classList.toggle('is-on',!!p[1]);e.setAttribute('aria-checked',String(!!p[1]));}});var s=$('memory-match-default-difficulty');if(s)s.value=memorySettings.difficulty;}
  function openGame() {
    stopTimer(); stopMusic(); getMemorySettings();
    document.body.classList.add('memory-match-immersive');
    goTo('memory-match');
    setGamesNav();
    showScreen('memory-match-menu'); updateSettingsUI();
    var openingThemes=['aurora','citrus','berry','ocean'];
    var openingPage=$('page-memory-match');
    if(openingPage)openingPage.dataset.boardTheme=openingThemes[Math.floor(Math.random()*openingThemes.length)];
    updateWallet();
    updateArcadeCard();
    updateRewardPreview();
    startMusic();
  }

  function exitGame() {
    var play=$('memory-match-play'),setup=$('memory-match-setup'),menu=$('memory-match-menu');
    if(play&&!play.hidden){
      if(window.confirm('Would you like to save your current Memory Match game before leaving?')){
        if(!saveCurrentMemoryMatchGame())window.alert('Praxi could not save this game on this device.');
      }else{clearSavedMemoryMatchGame();stopTimer();}
      stopMusic();
      showScreen('memory-match-setup');
      difficulty=memorySettings.difficulty||difficulty||'easy';
      document.querySelectorAll('[data-memory-difficulty]').forEach(function(button){
        var selected=button.dataset.memoryDifficulty===difficulty;
        button.classList.toggle('is-selected',selected);
        button.setAttribute('aria-pressed',String(selected));
      });
      updateRewardPreview();
      return;
    }
    if(setup&&!setup.hidden){
      stopMusic();showScreen('memory-match-menu');startMusic();return;
    }
    if(menu&&!menu.hidden){
      stopTimer();stopMusic();document.body.classList.remove('memory-match-immersive');
      goTo('games');setGamesNav();updateWallet();updateArcadeCard();return;
    }
    stopTimer();stopMusic();showScreen('memory-match-menu');startMusic();
  }

  function boot() {
    if (!$('page-memory-match') || !$('start-memory-match')) return;
    $('start-memory-match').addEventListener('click', openGame);

    var memoryRoot=$('page-memory-match');

    if(memoryRoot)memoryRoot.addEventListener('click',function(event){var button=event.target&&event.target.closest?event.target.closest('button'):null;if(!button||button.disabled||button.classList.contains('memory-match-card'))return;tone([880],'triangle',.075,.032,0);},true);

    document.addEventListener('visibilitychange',function(){if(document.hidden)stopMusic();else if(document.body.classList.contains('memory-match-immersive'))startMusic();});
    $('memory-match-back').addEventListener('click', exitGame);
    $('memory-match-exit').addEventListener('click',function(){showScreen('memory-match-menu');startMusic();});
    $('memory-match-begin').addEventListener('click',function(){
      var saved=readSavedMemoryMatchGame();
      if(saved){
        if(window.confirm('A saved Memory Match game was found. Would you like to continue where you left off?')){
          if(restoreMemoryMatchGame(saved))return;
        }
        clearSavedMemoryMatchGame();
      }
      startRound();
    });
    $('memory-match-play-open').addEventListener('click',function(){var saved=readSavedMemoryMatchGame();if(saved){if(window.confirm('A saved Memory Match game was found. Would you like to continue where you left off?')){if(restoreMemoryMatchGame(saved))return;}clearSavedMemoryMatchGame();}showScreen('memory-match-setup');difficulty=memorySettings.difficulty||'easy';document.querySelectorAll('[data-memory-difficulty]').forEach(function(b){var yes=b.dataset.memoryDifficulty===difficulty;b.classList.toggle('is-selected',yes);b.setAttribute('aria-pressed',String(yes));});updateRewardPreview();});
    $('memory-match-settings-open').addEventListener('click',function(){showScreen('memory-match-settings');updateSettingsUI();});
    $('memory-match-achievements-open').addEventListener('click',function(){showScreen('memory-match-achievements');renderAchievements();});$('memory-match-achievement-list').addEventListener('click',function(event){var button=event.target.closest('[data-claim-memory]');if(button)claimMemoryAchievement(button.dataset.claimMemory);});
    document.querySelectorAll('[data-memory-back-menu]').forEach(function(b){b.addEventListener('click',function(){showScreen('memory-match-menu');});});
    [['memory-match-sound-toggle','sound'],['memory-match-music-toggle','music']].forEach(function(p){$(p[0]).addEventListener('click',function(){memorySettings[p[1]]=!memorySettings[p[1]];saveMemorySettings();updateSettingsUI();if(p[1]==='music'&&!memorySettings.music){stopMusic();}else if(p[1]==='music'){startMusic();}});});
    $('memory-match-default-difficulty').addEventListener('change',function(){memorySettings.difficulty=this.value;saveMemorySettings();});
    $('memory-match-restart').addEventListener('click', startRound);
    $('memory-match-replay').addEventListener('click', startRound);

    document.querySelectorAll('[data-memory-difficulty]').forEach(function (button) {
      button.addEventListener('click', function () {
        difficulty = button.dataset.memoryDifficulty; memorySettings.difficulty=difficulty; saveMemorySettings();
        document.querySelectorAll('[data-memory-difficulty]').forEach(function (option) {
          var selected = option === button;
          option.classList.toggle('is-selected', selected);
          option.setAttribute('aria-pressed', String(selected));
        });
        updateRewardPreview();
      });
    });

    getMemorySettings(); updateSettingsUI();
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
