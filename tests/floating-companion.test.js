'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const service = fs.readFileSync(path.join(root, 'android/app/src/main/java/com/praxi/mobile/FloatingCompanionService.java'), 'utf8');
const native = fs.readFileSync(path.join(root, 'android/app/src/main/java/com/praxi/mobile/MainActivity.java'), 'utf8');
const home = fs.readFileSync(path.join(root, 'www/home.js'), 'utf8');

test('Dormant Eye reveals an explicit disable control after a long press', () => {
  assert.match(service, /postDelayed\(revealDismissControl, 550L\)/);
  assert.match(service, /close\.setText\("×"\)/);
  assert.match(service, /close\.setOnClickListener/);
  assert.match(service, /putBoolean\("floatingCompanionEnabled", false\)/);
  assert.match(service, /stopSelf\(\)/);
  assert.match(service, /if \(!longPressTriggered\)\s*\{\s*showManualCompanion\(\)/);
});

test('A dismissed Dormant Eye stays disabled when Android restarts the service', () => {
  assert.match(service, /if \(!getSharedPreferences\(MainActivity\.PREFS, MODE_PRIVATE\)[\s\S]{0,150}getBoolean\("floatingCompanionEnabled", false\)\)/);
  assert.match(service, /return START_NOT_STICKY/);
  assert.match(native, /public boolean isFloatingCompanionEnabled\(\)/);
  assert.match(home, /isFloatingCompanionEnabled\(\)/);
  assert.match(home, /saveSettings\(\{ floatingCompanionEnabled: false \}\)/);
});
