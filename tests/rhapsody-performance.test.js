'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');

test('Rhapsody Read Now stays in the native in-app browser without scraping page text on scroll', () => {
  const bridge = fs.readFileSync(path.join(root, 'www', 'js', 'bridge.js'), 'utf8');
  const native = fs.readFileSync(path.join(root, 'android', 'app', 'src', 'main', 'java', 'com', 'praxi', 'mobile', 'MainActivity.java'), 'utf8');
  const parser = path.join(root, 'android', 'app', 'src', 'main', 'java', 'com', 'praxi', 'mobile', 'RhapsodyReferenceParser.java');
  assert.match(bridge, /openReader\(RHAPSODY_URL, 'Rhapsody of Realities', 'rhapsody'\)/);
  assert.match(bridge, /PraxiNative\.openInAppBrowser/);
  assert.doesNotMatch(bridge, /PraxiReceiveRhapsodyStudy/);
  assert.doesNotMatch(native, /RhapsodyReferenceParser|extractRhapsodyStudyData|onRhapsodyStudyData|PraxiReceiveRhapsodyStudy/);
  assert.equal(fs.existsSync(parser), false);
});
