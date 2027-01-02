import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../www/index.html', import.meta.url), 'utf8');
const chat = await readFile(new URL('../www/js/praxiom-chat.js', import.meta.url), 'utf8');

test('Praxiom conversation controls stay inside the existing page', () => {
  assert.match(html, /id="page-praxiom"/);
  assert.match(html, /id="praxiom-new-chat"/);
  assert.match(html, /id="praxiom-history-toggle"/);
  assert.match(html, /id="praxiom-history-panel"[^>]*hidden/);
  assert.match(html, /id="praxiom-history-list"/);
  assert.doesNotMatch(chat, /PraxiShowPage|PraxiomLastPraxiPage|history-open/);
});

test('Praxiom chat uses authenticated backend conversation endpoints', () => {
  assert.match(chat, /\/api\/conversations/);
  assert.match(chat, /\/api\/chat/);
  assert.match(chat, /Authorization/);
  assert.match(chat, /conversationId/);
  assert.match(chat, /\/import/);
});
