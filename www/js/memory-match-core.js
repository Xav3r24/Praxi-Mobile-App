(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PraxiMemoryMatchCore = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  function shuffle(items, random) {
    var result = items.slice();
    var rng = typeof random === 'function' ? random : Math.random;
    for (var i = result.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var temp = result[i];
      result[i] = result[j];
      result[j] = temp;
    }
    return result;
  }

  function createDeck(images, pairCount, random) {
    var source = Array.isArray(images) ? images.filter(function (image) {
      return image && typeof image.id === 'string' && typeof image.src === 'string';
    }) : [];
    var count = Math.max(1, Math.min(Math.floor(Number(pairCount) || 1), source.length));
    var selected = shuffle(source, random).slice(0, count);
    var cards = [];
    selected.forEach(function (image) {
      cards.push({ id: image.id + '-a', pairId: image.id, image: image });
      cards.push({ id: image.id + '-b', pairId: image.id, image: image });
    });
    return { cards: shuffle(cards, random), selectedImageIds: selected.map(function (image) { return image.id; }) };
  }

  function isMatch(first, second) {
    return !!(first && second && first.id !== second.id && first.pairId === second.pairId);
  }

  function rewardForDifficulty(difficulty) {
    return ({ easy: 10, medium: 20, hard: 35, expert: 50, master: 75 })[difficulty] || 0;
  }

  function formatTime(seconds) {
    var value = Math.max(0, Math.floor(Number(seconds) || 0));
    var minutes = Math.floor(value / 60);
    var remainder = value % 60;
    return String(minutes).padStart(2, '0') + ':' + String(remainder).padStart(2, '0');
  }

  return {
    shuffle: shuffle,
    createDeck: createDeck,
    isMatch: isMatch,
    rewardForDifficulty: rewardForDifficulty,
    formatTime: formatTime
  };
});
