/* Praxi first-launch preferred-name flow. */
(function () {
  'use strict';
  function boot() {
    if (!window.PraxiStore || !window.PraxiStore.ready) return;
    window.PraxiStore.ready().then(function () {
      var settings = window.PraxiStore.getSettings() || {};
      if (settings.userNamePrompted === true) return;
      showNamePrompt();
    }).catch(function (error) { console.warn('[personalization] Could not check first-launch name:', error); });
  }
  function showNamePrompt() {
    var overlay = document.getElementById('name-onboarding');
    var form = document.getElementById('name-onboarding-form');
    var input = document.getElementById('name-onboarding-input');
    var status = document.getElementById('name-onboarding-status');
    var button = document.getElementById('name-onboarding-save');
    if (!overlay || !form || !input || !button) return;
    overlay.hidden = false;
    window.requestAnimationFrame(function () { overlay.classList.add('is-visible'); });
    window.setTimeout(function () { input.focus(); }, 80);
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var name = String(input.value || '').trim().replace(/\s+/g, ' ');
      if (!name) { if (status) status.textContent = 'Please enter the name Praxi should use.'; input.focus(); return; }
      button.disabled = true;
      if (status) status.textContent = 'Saving your preference…';
      var settings = Object.assign({}, window.PraxiStore.getSettings() || {}, { userName: name, userNamePrompted: true });
      var save = window.praxiAPI && window.praxiAPI.saveSettings ? window.praxiAPI.saveSettings(settings) : Promise.resolve(window.PraxiStore.saveSettings(settings));
      Promise.resolve(save).then(function () {
        if (status) status.textContent = 'Saved! Praxi will now call you ' + name + '. You can change this anytime in Settings.';
        window.dispatchEvent(new CustomEvent('praxi:name-changed'));
        window.setTimeout(function () { overlay.classList.remove('is-visible'); overlay.hidden = true; }, 1700);
      }).catch(function (error) {
        console.error('[personalization] Could not save preferred name:', error);
        button.disabled = false;
        if (status) status.textContent = 'Could not save that name. Please try again.';
      });
    });
  }
  window.PraxiPersonalization = {
    getName: function () { return window.PraxiStore && window.PraxiStore.getUserName ? window.PraxiStore.getUserName() : ''; },
    format: function (value) { return window.PraxiStore && window.PraxiStore.personalizeText ? window.PraxiStore.personalizeText(value) : String(value == null ? '' : value); }
  };
  boot();
})();
