'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');

test('Quick Notes editing tools remain beneath the mobile navigation layer', () => {
  const homeStyles = fs.readFileSync(path.join(root, 'www', 'home.css'), 'utf8');
  const mobileStyles = fs.readFileSync(path.join(root, 'www', 'css', 'mobile.css'), 'utf8');
  assert.match(homeStyles, /#page-new-note \.new-note-sticky-tools,[\s\S]*?#page-new-note \.new-note-toolbar\s*\{[^}]*z-index:\s*0/);
  assert.match(mobileStyles, /z-index:\s*850\s*!important/);
});
