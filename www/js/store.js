/* =========================================================
   PRAXI MOBILE — SINGLE-WRITER DATA STORE
   ---------------------------------------------------------
   This module is the ONLY writer of persisted app state on
   mobile (localStorage-backed, mirroring the desktop JSON
   file shapes exactly: settings, daily-goals, moment-ledger).
   The UI and the praxiAPI bridge read through here.
   ========================================================= */
(function () {
  'use strict';

  const KEYS = {
    settings: 'praxi.settings',
    goals: 'praxi.dailyGoals',
    moments: 'praxi.momentLedger',
    rhapsody: 'praxi.rhapsody',
    customConfessions: 'praxi.customConfessions',
    arcade: 'praxi.arcade',
    quickNotes: 'praxiQuickNotes',
    praxiomChat: 'praxi.praxiomChat',
    seasonalGoals: 'praxi.seasonalGoals'
  };

  // Fallback defaults (mirror of desktop config/settings.json).
  // Replaced by the real file when fetch succeeds.
  const FALLBACK_SETTINGS = {
    enabled: true,
    alwaysOnTop: false,
    soundEnabled: true,
    scrambleSoundEnabled: true,
    scrambleMusicEnabled: true,
    wordScrambleTheme: 'meadow',
    musicEnabled: true,
    floatingCompanionIntervalHours: 4,
    theme: 'dark',
    animationSpeed: 1,
    petSize: 100,
    horizontalPosition: 0,
    verticalPosition: 100,
    breakIntervalMinutes: 20,
    rhapsodyStartTime: '07:00',
    rhapsodyIntervalHours: 1,
    workIntervalHours: 2,
    // Each reminder type carries its own enabled flag so the schedule
    // UI can drive them independently (and the native notifier can
    // read them straight off).
    reminders: {
      breaks: { enabled: true },
      rhapsody: { enabled: true },
      greetings: { enabled: false },
      work: { enabled: false }
    },
    quietHours: { enabled: false, start: '22:00', end: '07:00' },
    dormantEyeSize: 90,
    pauseUntil: 0,
    summonButtonPosition: 'top-right',
    messageLibrary: {},
    userName: '',
    userNamePrompted: false
  };

  let settings = null;
  let messages = null;
  let readyPromise = null;

  function deepMerge(base, override) {
    if (override === undefined || override === null) return base;
    if (typeof base !== 'object' || base === null) return override;
    if (Array.isArray(base) || Array.isArray(override)) return override;
    const out = {};
    for (const k of Object.keys(base)) out[k] = deepMerge(base[k], override ? override[k] : undefined);
    if (override) {
      for (const k of Object.keys(override)) {
        if (!(k in out)) out[k] = override[k];
      }
    }
    return out;
  }

  function readJSON(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v ? JSON.parse(v) : fallback;
    } catch (e) {
      console.error('store read failed', key, e);
      return fallback;
    }
  }

  function writeJSON(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  function getPraxiomChatHistory() {
    const history = readJSON(KEYS.praxiomChat, []);
    if (!Array.isArray(history)) return [];
    return history
      .filter(function (item) {
        return item && (item.role === 'user' || item.role === 'assistant')
          && typeof item.content === 'string' && item.content.trim();
      })
      .slice(-60)
      .map(function (item) {
        return { role: item.role, content: item.content.slice(0, 6000) };
      });
  }

  function savePraxiomChatHistory(history) {
    const safeHistory = Array.isArray(history) ? history
      .filter(function (item) {
        return item && (item.role === 'user' || item.role === 'assistant')
          && typeof item.content === 'string' && item.content.trim();
      })
      .slice(-60)
      .map(function (item) {
        return { role: item.role, content: item.content.slice(0, 6000) };
      }) : [];
    writeJSON(KEYS.praxiomChat, safeHistory);
    return safeHistory;
  }

  async function init() {
    try {
      const res = await fetch('config/settings.json', { cache: 'no-store' });
      const fileSettings = await res.json();
      const savedSettings = readJSON(KEYS.settings, null);
      settings = deepMerge(fileSettings, savedSettings);
      if (savedSettings && savedSettings.scrambleMusicEnabled === undefined && typeof savedSettings.musicEnabled === 'boolean') settings.scrambleMusicEnabled = savedSettings.musicEnabled;
      if (savedSettings && typeof savedSettings.userName === 'string' && savedSettings.userName.trim()) settings.userNamePrompted = true;
    } catch (e) {
      const savedSettings = readJSON(KEYS.settings, null);
      settings = deepMerge(FALLBACK_SETTINGS, savedSettings);
      if (savedSettings && savedSettings.scrambleMusicEnabled === undefined && typeof savedSettings.musicEnabled === 'boolean') settings.scrambleMusicEnabled = savedSettings.musicEnabled;
      if (savedSettings && typeof savedSettings.userName === 'string' && savedSettings.userName.trim()) settings.userNamePrompted = true;
    }
    try {
      const res = await fetch('config/messages.json', { cache: 'no-store' });
      messages = await res.json();
    } catch (e) {
      messages = {};
    }
  }

  function getSettings() { return settings; }

  function getUserName() { return String(settings && settings.userName || '').trim(); }

  function personalizeText(value) {
    const name = getUserName() || 'there';
    return String(value == null ? '' : value)
      .replace(/\{\{?\s*name\s*\}?\}/gi, name)
      .replace(/\bXavier\b/gi, name);
  }

  // Guarantees init() (config fetch) has completed before a
  // caller reads settings/messages. The bridge awaits this.
  function ready() {
    if (!readyPromise) readyPromise = init();
    return readyPromise;
  }

  function saveSettings(s) {
    settings = deepMerge(settings || FALLBACK_SETTINGS, s || {});
    writeJSON(KEYS.settings, settings);
    return settings;
  }

  function getMessages() { return messages || {}; }

  function todayStr() { return new Date().toLocaleDateString('en-CA'); }

  function getGoals() {
    let goals = readJSON(KEYS.goals, null);
    if (!goals || !goals.today) {
      goals = { today: { date: todayStr(), goals: [] }, history: [], newDay: false };
    }
    return goals;
  }

  // Desktop-compatible rollover: archive yesterday, start fresh.
  function ensureCurrentDay() {
    const goals = getGoals();
    const now = todayStr();
    if (goals.today.date === now) return goals;
    const history = Array.isArray(goals.history) ? goals.history.slice() : [];
    if (goals.today.date && Array.isArray(goals.today.goals) && goals.today.goals.length) {
      history.unshift({ date: goals.today.date, goals: goals.today.goals });
    }
    const next = { today: { date: now, goals: [] }, history: history, newDay: true };
    saveGoals(next);
    return next;
  }

  function saveGoals(goals) {
    writeJSON(KEYS.goals, goals || getGoals());
    return getGoals();
  }

  // Long-running goals are stored separately from the daily rollover
  // structure so they are never archived or reset when a new day begins.
  function getSeasonalGoals() {
    const saved = readJSON(KEYS.seasonalGoals, []);
    return Array.isArray(saved) ? saved.filter((goal) => goal && typeof goal === 'object') : [];
  }

  function saveSeasonalGoals(goals) {
    const safeGoals = Array.isArray(goals) ? goals.filter((goal) => goal && typeof goal === 'object') : [];
    writeJSON(KEYS.seasonalGoals, safeGoals);
    return getSeasonalGoals();
  }

  function getMoments() { return readJSON(KEYS.moments, []); }

  // ---- Rhapsody reading state (date-keyed, desktop-compatible) ----

  function getRhapsody() {
    const r = readJSON(KEYS.rhapsody, null);
    if (!r || !Array.isArray(r.history)) return { history: [] };
    return r;
  }

  function computeStreak(history) {
    const days = new Set((history || []).map((h) => h.date));
    if (!days.size) return 0;
    let streak = 0;
    const cur = new Date();
    if (!days.has(todayStr())) cur.setDate(cur.getDate() - 1);
    const key = (d) => d.toLocaleDateString('en-CA');
    while (days.has(key(cur))) {
      streak += 1;
      cur.setDate(cur.getDate() - 1);
    }
    return streak;
  }

  function nowTime() {
    return new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }

  function getRhapsodyStatus() {
    const r = getRhapsody();
    const today = todayStr();
    const entry = r.history.find((h) => h.date === today);
    return {
      read: !!entry,
      topic: entry ? entry.topic : null,
      time: entry ? entry.time : null,
      readAt: entry ? (entry.readAt || null) : null,
      date: entry ? entry.date : null,
      reflection: entry ? (entry.reflection || '') : '',
      streak: computeStreak(r.history),
      history: r.history.slice()
    };
  }

  // Keep one Quick Notes entry for each Rhapsody reading date.
  // A stable ID makes edits/re-saves update the same note instead of duplicating it.
  function syncRhapsodyQuickNote(entry) {
    const notes = getQuickNotes();
    const id = 'rhapsody-' + entry.date;
    const now = new Date().toISOString();
    const escapeHtml = (value) => String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    const reflectionHtml = escapeHtml(entry.reflection || '').replace(/\r?\n/g, '<br>');
    const content = reflectionHtml ? '<p>' + reflectionHtml + '</p>' : '<p></p>';
    const existing = notes.find((note) => note && note.id === id);
    if (existing) {
      existing.title = entry.topic || 'Rhapsody reading';
      existing.content = content;
      existing.tags = Array.from(new Set([...(Array.isArray(existing.tags) ? existing.tags : []), 'Rhapsody']));
      existing.updatedAt = now;
      existing.archived = false;
    } else {
      notes.unshift({ id, title: entry.topic || 'Rhapsody reading', content, theme: 'praxi', tags: ['Rhapsody'], pinned: false, archived: false, createdAt: now, updatedAt: now });
    }
    saveQuickNotes(notes);
  }

  // `reflection` is the optional "what stood out to you" note the user
  // writes after reading. Additive: old history entries without it are
  // untouched and simply report an empty string.
  function markRhapsodyRead(topic, reflection) {
    const r = getRhapsody();
    const today = todayStr();
    const time = nowTime();
    const readAt = new Date().toISOString();
    const reflectionText = (reflection == null ? '' : String(reflection)).trim();
    const existing = r.history.find((h) => h.date === today);
    let finalTopic = topic || '';
    if (existing) {
      existing.topic = topic || existing.topic;
      existing.time = time;
      existing.readAt = readAt;
      existing.reflection = reflectionText;
      finalTopic = existing.topic;
    } else {
      finalTopic = topic || '';
      r.history.unshift({
        date: today,
        topic: finalTopic,
        time,
        readAt,
        reflection: reflectionText
      });
    }
    writeJSON(KEYS.rhapsody, r);
    const savedEntry = r.history.find((h) => h.date === today);
    if (savedEntry) syncRhapsodyQuickNote(savedEntry);
    return {
      read: true,
      topic: finalTopic,
      time,
      readAt,
      date: today,
      reflection: reflectionText,
      streak: computeStreak(r.history),
      history: r.history.slice()
    };
  }

  // ---- Quick Notes (same localStorage key the desktop app already
  // uses, so existing notes survive untouched; this store is now the
  // single writer) ----

  function getQuickNotes() {
    const list = readJSON(KEYS.quickNotes, []);
    return Array.isArray(list) ? list : [];
  }

  function saveQuickNotes(notes) {
    writeJSON(KEYS.quickNotes, Array.isArray(notes) ? notes : []);
    return true;
  }

  // ---- Custom confessions (user-authored, device-local) ----

  function getCustomConfessions() {
    const list = readJSON(KEYS.customConfessions, []);
    return Array.isArray(list) ? list : [];
  }

  function addCustomConfession(title, text) {
    const list = getCustomConfessions();
    const item = {
      id: 'custom-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8),
      title: String(title == null ? '' : title).trim() || 'My confession',
      text: String(text == null ? '' : text).trim(),
      createdAt: new Date().toISOString()
    };
    list.push(item);
    writeJSON(KEYS.customConfessions, list);
    return item;
  }

  function deleteCustomConfession(id) {
    const list = getCustomConfessions().filter((c) => c.id !== id);
    writeJSON(KEYS.customConfessions, list);
    return list;
  }

  function recordMoment(type, data) {
    const moments = getMoments();
    moments.push({
      id: Date.now() + '-' + Math.random().toString(36).slice(2, 8),
      timestamp: new Date().toISOString(),
      type: type,
      data: data || {}
    });
    writeJSON(KEYS.moments, moments);
    return moments[moments.length - 1];
  }

  // ---- Praxi Arcade (Games) stats ----
  // Additive, backward-compatible key. Missing/corrupt data falls back
  // to safe defaults and never throws, so existing installs are
  // unaffected. Only this store writes it.

  const ARCADE_DEFAULTS = {
    bestScore: 0,
    roundsPlayed: 0,
    bestAccuracy: 0,
    lastPlayedAt: 0,
    coins: 0,
    coinsEarned: 0,
    coinsByGame: { wordScramble: 0, memoryMatch: 0, soar: 0 },
    coinHistory: [],
    wordScramble: {
      achievements: {
        wordsmith: false,
        quickThinker: false,
        sharpMind: false,
        flawlessVocabulary: false,
        masterOfWords: false,
        fastFingers: false, puzzleVeteran: false, crosswordScholar: false,
        hardModeAce: false, hardcoreSolver: false, hintlessHero: false,
        pureLogic: false, flawlessStreak: false, centuryClub: false
      },
      claimedAchievements: {},
      puzzlesCompleted: 0,
      roundsCompleted: 0,
      quickSolves: 0,
      perfectRounds: 0,
      noHintRounds: 0,
      hardRounds: 0,
      levelsCompleted: { easy: 0, medium: 0, hard: 0 }
    },
    memoryMatch: {
      boardsCompleted: 0,
      totalMoves: 0,
      levelsCompleted: { easy: 0, medium: 0, hard: 0, expert: 0, master: 0 },
      bestMoves: { easy: 0, medium: 0, hard: 0, expert: 0, master: 0 },
      bestTime: { easy: 0, medium: 0, hard: 0, expert: 0, master: 0 },
      lastPlayedAt: 0
    }
  };

  function num(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
  }

  function normalizeWordScrambleProgress(value) {
    const source = value && typeof value === 'object' ? value : {};
    const defaults = ARCADE_DEFAULTS.wordScramble;
    const achievements = Object.assign({}, defaults.achievements, source.achievements || {});
    const levels = source.levelsCompleted && typeof source.levelsCompleted === 'object' ? source.levelsCompleted : {};
    return {
      achievements: achievements,
      claimedAchievements: source.claimedAchievements && typeof source.claimedAchievements === 'object' ? Object.assign({}, source.claimedAchievements) : {},
      puzzlesCompleted: num(source.puzzlesCompleted, 0),
      roundsCompleted: num(source.roundsCompleted, 0),
      quickSolves: num(source.quickSolves, 0),
      perfectRounds: num(source.perfectRounds, 0),
      noHintRounds: num(source.noHintRounds, 0),
      hardRounds: num(source.hardRounds, 0),
      levelsCompleted: {
        easy: num(levels.easy, 0),
        medium: num(levels.medium, 0),
        hard: num(levels.hard, 0)
      }
    };
  }

  function normalizeMemoryMatchProgress(value) {
    const source = value && typeof value === 'object' ? value : {};
    const levels = source.levelsCompleted && typeof source.levelsCompleted === 'object' ? source.levelsCompleted : {};
    const bestMoves = source.bestMoves && typeof source.bestMoves === 'object' ? source.bestMoves : {};
    const bestTime = source.bestTime && typeof source.bestTime === 'object' ? source.bestTime : {};
    return {
      boardsCompleted: num(source.boardsCompleted, 0), totalMoves: num(source.totalMoves, 0),
      levelsCompleted: { easy: num(levels.easy, 0), medium: num(levels.medium, 0), hard: num(levels.hard, 0), expert: num(levels.expert, 0), master: num(levels.master, 0) },
      bestMoves: { easy: num(bestMoves.easy, 0), medium: num(bestMoves.medium, 0), hard: num(bestMoves.hard, 0), expert: num(bestMoves.expert, 0), master: num(bestMoves.master, 0) },
      bestTime: { easy: num(bestTime.easy, 0), medium: num(bestTime.medium, 0), hard: num(bestTime.hard, 0), expert: num(bestTime.expert, 0), master: num(bestTime.master, 0) },
      achievements: source.achievements && typeof source.achievements === 'object' ? Object.assign({}, source.achievements) : {},
      claimedAchievements: source.claimedAchievements && typeof source.claimedAchievements === 'object' ? Object.assign({}, source.claimedAchievements) : {},
      lastPlayedAt: num(source.lastPlayedAt, 0)
    };
  }

  function getArcadeStats() {
    const raw = readJSON(KEYS.arcade, null);
    const source = raw && typeof raw === 'object' ? raw : {};
    const coinsByGame = Object.assign({}, ARCADE_DEFAULTS.coinsByGame, source.coinsByGame || {});
    Object.keys(coinsByGame).forEach(function (key) { coinsByGame[key] = num(coinsByGame[key], 0); });
    return {
      bestScore: num(source.bestScore, ARCADE_DEFAULTS.bestScore),
      roundsPlayed: num(source.roundsPlayed, ARCADE_DEFAULTS.roundsPlayed),
      bestAccuracy: num(source.bestAccuracy, ARCADE_DEFAULTS.bestAccuracy),
      lastPlayedAt: num(source.lastPlayedAt, ARCADE_DEFAULTS.lastPlayedAt),
      coins: num(source.coins, ARCADE_DEFAULTS.coins),
      coinsEarned: num(source.coinsEarned, ARCADE_DEFAULTS.coinsEarned),
      coinsByGame: coinsByGame,
      coinHistory: Array.isArray(source.coinHistory) ? source.coinHistory.slice(-100) : [],
      wordScramble: normalizeWordScrambleProgress(source.wordScramble),
      memoryMatch: normalizeMemoryMatchProgress(source.memoryMatch)
    };
  }

  function saveArcadeStats(patch) {
    const current = getArcadeStats();
    const incoming = patch && typeof patch === 'object' ? patch : {};
    const next = Object.assign({}, current);
    ['bestScore', 'roundsPlayed', 'bestAccuracy', 'lastPlayedAt', 'coins', 'coinsEarned'].forEach(function (key) {
      if (incoming[key] !== undefined) next[key] = num(incoming[key], current[key]);
    });
    if (incoming.coinsByGame && typeof incoming.coinsByGame === 'object') next.coinsByGame = Object.assign({}, current.coinsByGame, incoming.coinsByGame);
    if (Array.isArray(incoming.coinHistory)) next.coinHistory = incoming.coinHistory.slice(-100);
    if (incoming.wordScramble && typeof incoming.wordScramble === 'object') {
      next.wordScramble = normalizeWordScrambleProgress(deepMerge(current.wordScramble, incoming.wordScramble));
    }
    if (incoming.memoryMatch && typeof incoming.memoryMatch === 'object') {
      next.memoryMatch = normalizeMemoryMatchProgress(deepMerge(current.memoryMatch, incoming.memoryMatch));
    }
    writeJSON(KEYS.arcade, next);
    return next;
  }

  function getWordScrambleProgress() {
    return getArcadeStats().wordScramble;
  }

  function getMemoryMatchProgress() {
    return getArcadeStats().memoryMatch;
  }

  function saveMemoryMatchProgress(patch) {
    const current = getArcadeStats();
    const incoming = patch && typeof patch === 'object' ? patch : {};
    const merged = normalizeMemoryMatchProgress(deepMerge(current.memoryMatch, incoming));
    return saveArcadeStats({ memoryMatch: merged }).memoryMatch;
  }

  function saveWordScrambleProgress(patch) {
    const current = getArcadeStats();
    const incoming = patch && typeof patch === 'object' ? patch : {};
    const merged = normalizeWordScrambleProgress(deepMerge(current.wordScramble, incoming));
    return saveArcadeStats({ wordScramble: merged }).wordScramble;
  }

  function awardArcadeCoins(amount, source, details) {
    const reward = Math.floor(num(amount, 0));
    const current = getArcadeStats();
    if (!reward) return current;
    const entry = {
      amount: reward,
      source: String(source || 'Arcade activity'),
      details: details && typeof details === 'object' ? details : {},
      earnedAt: new Date().toISOString()
    };
    current.coins += reward;
    current.coinsEarned += reward;
    const gameKey = String(details && details.game || '').trim();
    if (gameKey) current.coinsByGame[gameKey] = num(current.coinsByGame[gameKey], 0) + reward;
    current.coinHistory.push(entry);
    current.coinHistory = current.coinHistory.slice(-100);
    writeJSON(KEYS.arcade, current);
    return current;
  }

  window.PraxiStore = {
    init: init,
    ready: ready,
    getSettings: getSettings,
    getUserName: getUserName,
    personalizeText: personalizeText,
    saveSettings: saveSettings,
    getMessages: getMessages,
    getGoals: getGoals,
    saveGoals: saveGoals,
    getSeasonalGoals: getSeasonalGoals,
    saveSeasonalGoals: saveSeasonalGoals,
    ensureCurrentDay: ensureCurrentDay,
    todayStr: todayStr,
    getMoments: getMoments,
    recordMoment: recordMoment,
    getRhapsodyStatus: getRhapsodyStatus,
    markRhapsodyRead: markRhapsodyRead,
    getCustomConfessions: getCustomConfessions,
    addCustomConfession: addCustomConfession,
    deleteCustomConfession: deleteCustomConfession,
    getArcadeStats: getArcadeStats,
    saveArcadeStats: saveArcadeStats,
    getWordScrambleProgress: getWordScrambleProgress,
    saveWordScrambleProgress: saveWordScrambleProgress,
    getMemoryMatchProgress: getMemoryMatchProgress,
    saveMemoryMatchProgress: saveMemoryMatchProgress,
    awardArcadeCoins: awardArcadeCoins,
    getQuickNotes: getQuickNotes,
    saveQuickNotes: saveQuickNotes,
    getPraxiomChatHistory: getPraxiomChatHistory,
    savePraxiomChatHistory: savePraxiomChatHistory,
    deepMerge: deepMerge
  };
})();