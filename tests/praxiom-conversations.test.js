import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../www/index.html', import.meta.url), 'utf8');
const chat = await readFile(new URL('../www/js/praxiom-chat.js', import.meta.url), 'utf8');

test('Praxiom conversation controls stay inside the existing page', () => {
  assert.match(html, /id="page-praxiom"/);
  assert.match(html, /id="praxiom-new-chat"/);
  assert.match(html, /id="praxiom-menu-toggle"/);
  assert.match(html, /id="praxiom-side-drawer"/);
  assert.match(html, /id="praxiom-history-panel"/);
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


test('Praxiom opens as an isolated overlay with a return control and branded loader', () => {
  assert.match(html, /id="page-praxiom"[^>]*praxiom-overlay/);
  assert.match(html, /id="praxiom-close"/);
  assert.match(html, /id="praxiom-loading-screen"/);
  assert.match(html, /assets\/praxiom%20logo\.png/);
});

test('Praxiom chat provides subtle response and thinking feedback', async () => {
  assert.match(chat, /praxiom-thinking-dots/);
  assert.match(chat, /is-entering/);
  assert.match(chat, /praxiom-opened/);
  assert.match(chat, /praxiom-suggestion/);
});


test('Praxiom navigation drawer contains New Chat, searchable History and Settings', () => {
  assert.match(html, /id="praxiom-new-chat"/);
  assert.match(html, /id="praxiom-history-search"/);
  assert.match(html, /id="praxiom-settings-open"/);
  assert.match(html, /id="praxiom-settings-view"/);
  assert.match(html, /id="praxiom-settings-signout"/);
  assert.doesNotMatch(html, /praxiom-history-toggle/);
});

test('Praxiom account identity and greeting reuse the Praxi profile name', () => {
  assert.match(chat, /PraxiStore/);
  assert.match(chat, /getUserName/);
  assert.match(chat, /greetingForUser/);
  assert.match(chat, /praxiom-settings-email/);
  assert.match(chat, /filterHistory/);
});
