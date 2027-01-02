'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'www', 'index.html'), 'utf8');
const goals = fs.readFileSync(path.join(root, 'www', 'goals.js'), 'utf8');
const daily = fs.readFileSync(path.join(root, 'www', 'daily-goals.js'), 'utf8');
const home = fs.readFileSync(path.join(root, 'www', 'home.js'), 'utf8');
const storeSource = fs.readFileSync(path.join(root, 'www', 'js', 'store.js'), 'utf8');

test('Goals page restores the unified daily and seasonal experience', () => {
  assert.match(html, /<h1>🎯 Goals<\/h1>/);
  assert.match(html, /YOUR JOURNEY, IN VIEW/);
  assert.match(html, /data-goals-view="daily"/);
  assert.match(html, /data-goals-view="seasonal"/);
  assert.match(html, /id="goals-overview-daily"/);
  assert.match(html, /id="goals-overview-seasonal"/);
  assert.match(html, /id="seasonal-goal-dialog"/);
  assert.match(html, /href="goals\.css"/);
  assert.match(html, /src="goals\.js"/);
  assert.match(home, /case 'Goals':/);
});

test('Seasonal goals persist separately from daily rollover goals', () => {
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
  assert.equal(store.getSeasonalGoals().length, 0);
  store.saveSeasonalGoals([{ id: 'seasonal-test', title: 'Finish a project' }]);
  assert.equal(store.getSeasonalGoals()[0].id, 'seasonal-test');
  assert.equal(values.has('praxi.seasonalGoals'), true);
});

test('Daily goal updates refresh the unified Goals overview', () => {
  assert.match(daily, /praxi:daily-goals-updated/);
  assert.match(goals, /praxi:daily-goals-updated/);
  assert.match(goals, /getSeasonalGoals/);
  assert.match(goals, /saveSeasonalGoals/);
});
