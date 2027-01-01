/* Praxiom's account-based conversation workspace. */
(function () {
  'use strict';

  const MAX_CONTEXT_MESSAGES = 12;
  const config = window.PraxiomConfig || {};
  const apiBase = String(config.apiBaseUrl || '').trim().replace(/\/+$/, '');
  const byId = id => document.getElementById(id);

  function init() {
    const page = byId('page-praxiom');
    const list = byId('praxiom-messages');
    const form = byId('praxiom-composer');
    const input = byId('praxiom-input');
    const send = byId('praxiom-send');
    const status = byId('praxiom-connection');
    const historyList = byId('praxiom-history-list');
    if (!page || !list || !form || !input || !send || !status || !historyList) return;

    let conversations = [];
    let activeConversationId = null;
    let history = [];
    let sending = false;
    let mobileHistoryOpen = false;
    let loadedUid = null;

    function askUser({ title, message, value = '', input = false, confirmText = 'Continue', danger = false }) {
      const dialog = byId('praxiom-action-dialog');
      const heading = byId('praxiom-dialog-title');
      const copy = byId('praxiom-dialog-message');
      const field = byId('praxiom-dialog-input');
      const cancel = byId('praxiom-dialog-cancel');
      const confirm = byId('praxiom-dialog-confirm');
      if (!dialog || !heading || !copy || !field || !cancel || !confirm) return Promise.resolve(null);
      heading.textContent = title;
      copy.textContent = message;
      field.hidden = !input;
      field.value = value;
      confirm.textContent = confirmText;
      confirm.style.background = danger ? '#b84d5b' : '';
      dialog.hidden = false;
      if (input) setTimeout(() => field.focus(), 40);
      return new Promise(resolve => {
        let settled = false;
        const finish = result => {
          if (settled) return;
          settled = true;
          dialog.hidden = true;
          cancel.removeEventListener('click', onCancel);
          confirm.removeEventListener('click', onConfirm);
          field.removeEventListener('keydown', onKey);
          dialog.removeEventListener('click', onBackdrop);
          resolve(result);
        };
        const onCancel = () => finish(null);
        const onConfirm = () => finish(input ? field.value.trim() : true);
        const onKey = event => {
          if (event.key === 'Enter' && input) { event.preventDefault(); onConfirm(); }
          if (event.key === 'Escape') onCancel();
        };
        const onBackdrop = event => {
          if (event.target && event.target.hasAttribute('data-praxiom-dialog-close')) onCancel();
        };
        cancel.addEventListener('click', onCancel);
        confirm.addEventListener('click', onConfirm);
        field.addEventListener('keydown', onKey);
        dialog.addEventListener('click', onBackdrop);
      });
    }

    function setStatus(message, mode) {
      status.classList.toggle('is-online', mode === 'online');
      status.classList.toggle('is-error', mode === 'error');
      const label = status.querySelector('span:last-child');
      if (label) label.textContent = message;
    }

    function signedIn() {
      return Boolean(window.PraxiomAuth && window.PraxiomAuth.ready && window.PraxiomAuth.currentUser);
    }

    async function request(path, options) {
      if (!signedIn()) throw new Error('Sign in to your Praxi account to continue.');
      const token = await window.PraxiomAuth.getIdToken();
      const response = await fetch(apiBase + path, Object.assign({
        headers: { 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' },
        cache: 'no-store'
      }, options || {}));
      let payload = {};
      try { payload = await response.json(); } catch (_) {}
      if (!response.ok) throw new Error(payload && payload.error && payload.error.message || 'Praxiom could not complete that action.');
      return payload;
    }

    function niceDate(value) {
      const date = value && typeof value === 'object' && value._seconds
        ? new Date(value._seconds * 1000)
        : new Date(value || 0);
      if (!Number.isFinite(date.getTime()) || !value) return '';
      const today = new Date();
      if (date.toDateString() === today.toDateString()) {
        return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      }
      return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
    }

    function renderHistory() {
      const query = String(byId('praxiom-history-search')?.value || '').trim().toLowerCase();
      historyList.textContent = '';
      const filtered = conversations.filter(item => String(item.title || 'New chat').toLowerCase().includes(query));
      if (!filtered.length) {
        const empty = document.createElement('p');
        empty.className = 'praxiom-history-empty';
        empty.textContent = query ? 'No conversations match that search.' : 'Your conversations will appear here.';
        historyList.appendChild(empty);
        return;
      }
      filtered.forEach(item => {
        const row = document.createElement('div');
        row.className = 'praxiom-history-item' + (item.id === activeConversationId ? ' is-active' : '');
        row.setAttribute('role', 'listitem');

        const open = document.createElement('button');
        open.type = 'button';
        open.className = 'praxiom-history-open';
        const title = document.createElement('strong');
        title.textContent = item.title || 'New chat';
        const meta = document.createElement('span');
        meta.textContent = niceDate(item.updatedAt) || 'New conversation';
        open.append(title, meta);
        open.addEventListener('click', () => loadConversation(item.id));

        const actions = document.createElement('button');
        actions.type = 'button';
        actions.className = 'praxiom-history-more';
        actions.textContent = '···';
        actions.setAttribute('aria-label', 'Conversation actions');
        actions.title = 'Rename or delete';
        actions.addEventListener('click', event => {
          event.stopPropagation();
          renameConversation(item.id);
        });
        row.append(open, actions);
        historyList.appendChild(row);
      });
    }

    function renderMessages() {
      list.textContent = '';
      if (!history.length) {
        const welcome = document.createElement('div');
        welcome.className = 'praxiom-empty';
        const heading = document.createElement('strong');
        heading.textContent = 'A space to think things through.';
        const copy = document.createElement('span');
        copy.textContent = 'Ask a question, explore an idea or talk through your next step with Praxiom.';
        welcome.append(heading, copy);
        list.appendChild(welcome);
      } else {
        history.forEach(message => {
          const bubble = document.createElement('div');
          bubble.className = 'praxiom-message ' + message.role;
          bubble.textContent = message.content;
          bubble.setAttribute('role', 'listitem');
          list.appendChild(bubble);
        });
      }
      list.scrollTop = list.scrollHeight;
    }

    function updateConversationHeading(conversation) {
      byId('praxiom-current-title').textContent = conversation?.title || 'New chat';
      byId('praxiom-current-meta').textContent = conversation?.updatedAt
        ? 'Last active ' + niceDate(conversation.updatedAt)
        : 'A fresh conversation';
    }

    function setBusy(value) {
      sending = value;
      send.disabled = value || !apiBase || !signedIn();
      input.disabled = value || !apiBase || !signedIn();
      send.innerHTML = value ? 'Sending…' : 'Send <span aria-hidden="true">↗</span>';
    }

    async function refreshConversations() {
      const payload = await request('/api/conversations');
      conversations = Array.isArray(payload.conversations) ? payload.conversations : [];
      renderHistory();
      return conversations;
    }

    async function loadConversation(id) {
      if (sending || !id) return;
      try {
        const payload = await request('/api/conversations/' + encodeURIComponent(id));
        const conversation = payload.conversation;
        if (!conversation) throw new Error('That conversation could not be opened.');
        activeConversationId = conversation.id;
        history = (conversation.messages || []).filter(item =>
          (item.role === 'user' || item.role === 'assistant') && typeof item.content === 'string'
        ).map(item => ({ role: item.role, content: item.content }));
        updateConversationHeading(conversation);
        renderMessages();
        renderHistory();
        closeMobileHistory();
        setStatus('Your conversation is ready.', 'online');
      } catch (error) {
        setStatus(error.message, 'error');
      }
    }

    async function createConversation(initialMessages) {
      if (sending) return;
      try {
        const payload = await request('/api/conversations', { method: 'POST', body: '{}' });
        const conversation = payload.conversation;
        if (!conversation || !conversation.id) throw new Error('Could not start a new conversation.');
        let migrationFailed = false;
        if (Array.isArray(initialMessages) && initialMessages.length) {
          try {
            await request('/api/conversations/' + encodeURIComponent(conversation.id) + '/import', {
              method: 'POST', body: JSON.stringify({ messages: initialMessages })
            });
          } catch (_) { migrationFailed = true; }
        }
        await refreshConversations();
        await loadConversation(conversation.id);
        if (migrationFailed) setStatus('Your older on-device chat could not be imported yet. It remains saved on this device.', 'error');
        input.focus();
      } catch (error) {
        setStatus(error.message, 'error');
      }
    }

    async function renameConversation(id) {
      const item = conversations.find(conversation => conversation.id === id);
      const title = await askUser({
        title: 'Rename conversation',
        message: 'Choose a name that will help you find this chat later.',
        value: item?.title || 'New chat',
        input: true,
        confirmText: 'Save'
      });
      if (!title) return;
      try {
        await request('/api/conversations/' + encodeURIComponent(id), {
          method: 'PATCH', body: JSON.stringify({ title: title.trim() })
        });
        await refreshConversations();
        if (id === activeConversationId) updateConversationHeading({ title: title.trim() });
      } catch (error) { setStatus(error.message, 'error'); }
    }

    async function deleteConversation(id) {
      const confirmed = await askUser({
        title: 'Delete conversation?',
        message: 'This will permanently delete this conversation and its saved messages.',
        confirmText: 'Delete',
        danger: true
      });
      if (!confirmed) return;
      try {
        await request('/api/conversations/' + encodeURIComponent(id), { method: 'DELETE' });
        if (id === activeConversationId) {
          activeConversationId = null;
          history = [];
          renderMessages();
        }
        await refreshConversations();
        if (!activeConversationId && conversations.length) await loadConversation(conversations[0].id);
        else if (!activeConversationId) updateConversationHeading(null);
      } catch (error) { setStatus(error.message, 'error'); }
    }

    async function sendMessage(text) {
      const content = String(text || '').trim();
      if (!content || sending || !signedIn() || !apiBase) return;
      if (!activeConversationId) await createConversation();
      if (!activeConversationId) return;

      const previousHistory = history.slice();
      history.push({ role: 'user', content });
      renderMessages();
      input.value = '';
      setBusy(true);
      const pending = document.createElement('div');
      pending.className = 'praxiom-message assistant pending';
      pending.textContent = 'Praxiom is thinking…';
      list.appendChild(pending);
      list.scrollTop = list.scrollHeight;

      try {
        const payload = await request('/api/chat', {
          method: 'POST',
          body: JSON.stringify({
            conversationId: activeConversationId,
            messages: history.slice(-MAX_CONTEXT_MESSAGES)
          })
        });
        if (!payload || typeof payload.reply !== 'string' || !payload.reply.trim()) {
          throw new Error('Praxiom returned an empty response. Please try again.');
        }
        history.push({ role: 'assistant', content: payload.reply.trim() });
        await refreshConversations();
        const current = conversations.find(item => item.id === activeConversationId);
        updateConversationHeading(current || { title: payload.reply.trim().slice(0, 48) });
        renderMessages();
        setStatus('Connected. Your conversation is saved.', 'online');
      } catch (error) {
        history = previousHistory;
        renderMessages();
        setStatus(error.message, 'error');
      } finally {
        pending.remove();
        setBusy(false);
      }
    }

    function closeMobileHistory() {
      mobileHistoryOpen = false;
      page.classList.remove('history-open');
    }

    byId('praxiom-new-chat')?.addEventListener('click', createConversation);
    byId('praxiom-history-search')?.addEventListener('input', renderHistory);
    byId('praxiom-rename')?.addEventListener('click', () => activeConversationId && renameConversation(activeConversationId));
    byId('praxiom-delete')?.addEventListener('click', () => activeConversationId && deleteConversation(activeConversationId));
    byId('praxiom-mobile-history')?.addEventListener('click', () => {
      mobileHistoryOpen = !mobileHistoryOpen;
      page.classList.toggle('history-open', mobileHistoryOpen);
    });
    byId('praxiom-history-backdrop')?.addEventListener('click', closeMobileHistory);
    byId('praxiom-back')?.addEventListener('click', () => {
      const previous = window.PraxiomLastPraxiPage || 'home';
      if (typeof window.PraxiShowPage === 'function') window.PraxiShowPage(previous);
      else document.getElementById('page-home')?.classList.add('active');
    });
    byId('praxiom-account-toggle')?.addEventListener('click', () => {
      if (!signedIn()) return;
      const panel = byId('praxiom-auth-session');
      if (panel) panel.hidden = !panel.hidden;
    });
    byId('praxiom-signout-shortcut')?.addEventListener('click', () => byId('praxiom-auth-signout')?.click());

    form.addEventListener('submit', event => {
      event.preventDefault();
      sendMessage(input.value);
    });
    input.addEventListener('keydown', event => {
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        form.requestSubmit();
      }
    });

    function syncWorkspaceMode() {
      const active = page.classList.contains('active');
      document.body.classList.toggle('praxiom-workspace-active', active);
      if (!active) closeMobileHistory();
    }
    new MutationObserver(syncWorkspaceMode).observe(page, { attributes: true, attributeFilter: ['class'] });
    syncWorkspaceMode();

    async function onAuthState() {
      if (!window.PraxiomAuth || !window.PraxiomAuth.ready) return;
      if (!signedIn()) {
        loadedUid = null;
        conversations = [];
        activeConversationId = null;
        history = [];
        renderHistory();
        renderMessages();
        setStatus('Sign in to your Praxi account to open your conversations.', 'offline');
        return;
      }
      const uid = window.PraxiomAuth.currentUser.uid;
      if (loadedUid === uid) return;
      loadedUid = uid;
      if (!apiBase || !/^https:\/\//i.test(apiBase)) {
        setStatus('The secure Praxiom server address is not configured.', 'error');
        return;
      }
      try {
        setStatus('Loading your conversations…', 'offline');
        const items = await refreshConversations();
        if (items.length) {
          await loadConversation(items[0].id);
        } else {
          let legacy = [];
          try {
            const local = window.PraxiStore && window.PraxiStore.getPraxiomChatHistory
              ? window.PraxiStore.getPraxiomChatHistory() : [];
            let chars = 0;
            for (let index = local.length - 1; index >= 0 && legacy.length < 60; index -= 1) {
              const message = local[index];
              if (!message || !['user', 'assistant'].includes(message.role) || typeof message.content !== 'string') continue;
              if (chars + message.content.length > 12000) continue;
              chars += message.content.length;
              legacy.unshift({ role: message.role, content: message.content });
            }
          } catch (_) { legacy = []; }
          const shouldMigrate = legacy.length ? await askUser({
            title: 'Bring your previous chats?',
            message: 'We found an older Praxiom conversation saved on this device. Move it into your signed-in Praxi account so it can follow you across devices?',
            confirmText: 'Move chats'
          }) : false;
          await createConversation(shouldMigrate ? legacy : []);
        }
        setBusy(false);
      } catch (error) {
        loadedUid = null;
        setStatus(error.message, 'error');
      }
    }

    renderMessages();
    setStatus('Checking your Praxi account…', 'offline');
    window.addEventListener('praxiom-auth-state', onAuthState);
    if (window.PraxiomAuthReady) window.PraxiomAuthReady.then(onAuthState).catch(error => setStatus(error.message, 'error'));
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
