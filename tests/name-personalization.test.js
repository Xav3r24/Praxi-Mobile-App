'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('the store applies the saved preferred name to legacy and tokenized messages', async () => {
  const memory = new Map();
  const context = {
    window: {},
    localStorage: { getItem: key => memory.get(key) || null, setItem: (key, value) => memory.set(key, value) },
    fetch: async url => ({ json: async () => url.indexOf('settings') >= 0 ? { userName: '', userNamePrompted: false } : {} }),
    console
  };
  vm.runInNewContext(read('www/js/store.js'), context);
  const store = context.window.PraxiStore;
  await store.ready();
  store.saveSettings({ userName: 'David' });
  assert.equal(store.getUserName(), 'David');
  assert.equal(store.personalizeText('Hello Xavier, {name} and {{name}}.'), 'Hello David, David and David.');
});

test('existing users with a saved name bypass first-launch onboarding', async () => {
  const memory = new Map([['praxi.settings', JSON.stringify({ userName: 'David' })]]);
  const context = {
    window: {},
    localStorage: { getItem: key => memory.get(key) || null, setItem: (key, value) => memory.set(key, value) },
    fetch: async url => ({ json: async () => url.indexOf('settings') >= 0 ? { userName: '', userNamePrompted: false } : {} }),
    console
  };
  vm.runInNewContext(read('www/js/store.js'), context);
  await context.window.PraxiStore.ready();
  assert.equal(context.window.PraxiStore.getSettings().userNamePrompted, true);
});

test('first launch asks for a name and makes it editable in Settings', () => {
  assert.match(read('www/index.html'), /id="name-onboarding"/);
  assert.match(read('www/index.html'), /What should I call you\?/);
  assert.match(read('www/js/name-personalization.js'), /userNamePrompted === true/);
  assert.match(read('www/js/name-personalization.js'), /userName: name, userNamePrompted: true/);
  assert.match(read('www/js/name-personalization.js'), /You can change this anytime in Settings/);
});

test('native notifications and home widgets use the saved preferred name', () => {
  assert.match(read('android/app/src/main/java/com/praxi/mobile/PraxiNotifications.java'), /putString\("user_name"/);
  assert.match(read('android/app/src/main/java/com/praxi/mobile/PraxiWidgetProvider.java'), /preferredName/);
  assert.match(read('android/app/src/main/java/com/praxi/mobile/MainActivity.java'), /PraxiWidgetProvider\.refreshAll/);
});

test('new installations have no developer-specific default display name', () => {
  const settings = JSON.parse(read('www/config/settings.json'));
  assert.equal(settings.userName, '');
  assert.equal(settings.userNamePrompted, false);
});
