/* =========================================================
   PRAXIOM CHAT + CONVERSATION HISTORY
   Keeps the existing Praxi page model. Conversation records
   are stored by the authenticated backend, not in app state.
   ========================================================= */
(function () {
  'use strict';

  const MAX_CONTEXT_MESSAGES = 12;
  const LEGACY_IMPORT_FLAG = 'praxi.praxiomLegacyImported';
  const config = window.PraxiomConfig || {};
  const apiBase = String(config.apiBaseUrl || '').trim().replace(/\/+$/, '');

  function byId(id) { return document.getElementById(id); }

  function init() {
    const page = byId('page-praxiom');
    const list = byId('praxiom-messages');
    const form = byId('praxiom-composer');
    const input = byId('praxiom-input');
    const send = byId('praxiom-send');
    const status = byId('praxiom-connection');
    const titleNode = byId('praxiom-current-title');
    const newChatButton = byId('praxiom-new-chat');
    const historyPanel = byId('praxiom-history-panel');
    const historyList = byId('praxiom-history-list');
    const loadingScreen = byId('praxiom-loading-screen');
    const menuToggle = byId('praxiom-menu-toggle');
    const drawer = byId('praxiom-side-drawer');
    const drawerScrim = byId('praxiom-drawer-scrim');
    const historySearch = byId('praxiom-history-search');
    const settingsView = byId('praxiom-settings-view');
    const settingsOpen = byId('praxiom-settings-open');
    const settingsBack = byId('praxiom-settings-back');
    let loadingTimer = null;
    if (!page || !list || !form || !input || !send || !status ||
        !titleNode || !newChatButton || !historyPanel || !historyList ||
        !menuToggle || !drawer || !drawerScrim || !settingsView) return;

    let conversations = [];
    let activeConversationId = null;
    let history = [];
    let sending = false;
    let loading = false;
    let initializedUid = null;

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
      if (!response.ok) {
        throw new Error(payload && payload.error && payload.error.message || 'Praxiom could not complete that action.');
      }
      return payload;
    }

    function dateValue(value) {
      if (!value) return null;
      if (typeof value.toDate === 'function') return value.toDate();
      if (typeof value === 'object' && Number.isFinite(value._seconds)) return new Date(value._seconds * 1000);
      if (typeof value === 'object' && Number.isFinite(value.seconds)) return new Date(value.seconds * 1000);
      const date = new Date(value);
      return Number.isFinite(date.getTime()) ? date : null;
    }

    function displayDate(value) {
      const date = dateValue(value);
      if (!date) return 'New conversation';
      const today = new Date();
      if (date.toDateString() === today.toDateString()) {
        return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      }
      return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
    }

    function renderMessages(animateLast) {
      list.textContent = '';
      if (!history.length) {
        const welcome = document.createElement('div');
        welcome.className = 'praxiom-empty';
        const mark = document.createElement('img');
        mark.className = 'praxiom-welcome-mark';
        mark.src = 'assets/praxiom%20logo.png';
        mark.alt = '';
        const eyebrow = document.createElement('span');
        eyebrow.className = 'praxiom-welcome-eyebrow';
        eyebrow.textContent = 'YOUR THINKING PARTNER';
        const heading = document.createElement('strong');
        heading.textContent = greetingForUser();
        const copy = document.createElement('span');
        copy.textContent = 'Ask naturally. Work through an idea, learn something new or plan your next step.';
        const suggestions = document.createElement('div');
        suggestions.className = 'praxiom-suggestions';
        [
          ['Learn something', 'Explain a topic clearly'],
          ['Study scripture', 'Explore a passage'],
          ['Plan my week', 'Turn priorities into steps'],
          ['Think it through', 'Work through an idea']
        ].forEach(function (suggestion) {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'praxiom-suggestion';
          const title = document.createElement('strong');
          title.textContent = suggestion[0];
          const detail = document.createElement('span');
          detail.textContent = suggestion[1];
          button.append(title, detail);
          button.addEventListener('click', function () {
            input.value = suggestion[1] === 'Explain a topic clearly' ? 'Help me understand a topic: ' :
              suggestion[1] === 'Explore a passage' ? 'Help me study this scripture: ' :
              suggestion[1] === 'Turn priorities into steps' ? 'Help me plan my week. My priorities are: ' :
              'Help me think through this idea: ';
            input.focus();
          });
          suggestions.appendChild(button);
        });
        welcome.append(mark, eyebrow, heading, copy, suggestions);
        list.appendChild(welcome);
      } else {
        history.forEach(function (message, index) {
          const bubble = document.createElement('div');
          bubble.className = 'praxiom-message ' + message.role;
          bubble.textContent = message.content;
          bubble.setAttribute('role', 'listitem');
          if (animateLast && index === history.length - 1) {
            bubble.classList.add('is-entering');
            requestAnimationFrame(function () { bubble.classList.remove('is-entering'); });
          }
          list.appendChild(bubble);
        });
      }
      list.scrollTop = list.scrollHeight;
    }

    function renderHistory() {
      historyList.textContent = '';
      if (!conversations.length) {
        const empty = document.createElement('p');
        empty.className = 'praxiom-history-empty';
        empty.textContent = 'No saved conversations yet. Start a New Chat to begin.';
        historyList.appendChild(empty);
        return;
      }
      conversations.forEach(function (conversation) {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'praxiom-history-item' +
          (conversation.id === activeConversationId ? ' is-active' : '');
        item.setAttribute('role', 'listitem');
        const name = document.createElement('strong');
        name.textContent = conversation.title || 'New chat';
        const meta = document.createElement('span');
        meta.textContent = displayDate(conversation.updatedAt);
        item.append(name, meta);
        item.addEventListener('click', function () { loadConversation(conversation.id); });
        historyList.appendChild(item);
      });
      filterHistory();
    }

    function updateTitle(conversation) {
      titleNode.textContent = conversation && conversation.title || 'New chat';
    }

    function getPraxiName() {
      try {
        const store = window.PraxiStore;
        const value = store && typeof store.getUserName === 'function' ? store.getUserName() : '';
        return typeof value === 'string' ? value.trim() : '';
      } catch (_) { return ''; }
    }

    function greetingForUser() {
      const name = getPraxiName();
      const hour = new Date().getHours();
      const time = hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : hour < 21 ? 'evening' : 'night';
      const options = {
        morning: ['Good morning', 'A fresh morning,', 'Morning'],
        afternoon: ['Good afternoon', 'Hope your day is going well,', 'Hey'],
        evening: ['Good evening', 'Winding down or still building,', 'Hey'],
        night: ['Still up,', 'Good evening', 'Hey']
      };
      const greeting = options[time][Math.floor(Math.random() * options[time].length)];
      return name ? greeting + ' ' + name + '. What are we working on today?' :
        greeting + '. What are we working on today?';
    }

    function updateAccountIdentity(email) {
      const name = getPraxiName() || 'Praxi account';
      const initial = name.charAt(0).toUpperCase() || 'P';
      ['praxiom-account-name', 'praxiom-settings-name'].forEach(function (id) {
        const node = byId(id); if (node) node.textContent = name;
      });
      ['praxiom-account-avatar', 'praxiom-settings-avatar'].forEach(function (id) {
        const node = byId(id); if (node) node.textContent = initial;
      });
      const emailNode = byId('praxiom-settings-email');
      if (emailNode) emailNode.textContent = email || 'Not signed in';
    }

    function setDrawerOpen(open) {
      drawer.classList.toggle('is-open', open);
      drawer.setAttribute('aria-hidden', open ? 'false' : 'true');
      drawerScrim.hidden = !open;
      menuToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      document.body.classList.toggle('praxiom-drawer-open', open);
    }

    function closeDrawer() { setDrawerOpen(false); }

    function showSettings(open) {
      settingsView.hidden = !open;
      settingsView.setAttribute('aria-hidden', open ? 'false' : 'true');
      page.classList.toggle('praxiom-settings-open', open);
      if (open) closeDrawer();
    }

    function filterHistory() {
      const query = String(historySearch && historySearch.value || '').trim().toLowerCase();
      historyList.querySelectorAll('.praxiom-history-item').forEach(function (item) {
        item.hidden = query && !item.textContent.toLowerCase().includes(query);
      });
    }

    function setBusy(value) {
      sending = value;
      send.disabled = value || loading || !apiBase || !signedIn();
      input.disabled = value || loading || !apiBase || !signedIn();
      newChatButton.disabled = value || loading || !signedIn();
      menuToggle.disabled = value || loading || !signedIn();
      send.textContent = value ? 'Sending…' : 'Send';
    }

    async function refreshConversations() {
      const payload = await request('/api/conversations');
      conversations = Array.isArray(payload.conversations) ? payload.conversations : [];
      renderHistory();
      return conversations;
    }

    async function loadConversation(id) {
      if (sending || loading || !id) return;
      loading = true;
      setBusy(false);
      input.disabled = true;
      send.disabled = true;
      try {
        const payload = await request('/api/conversations/' + encodeURIComponent(id));
        const conversation = payload.conversation;
        if (!conversation) throw new Error('That conversation could not be opened.');
        activeConversationId = conversation.id;
        history = (conversation.messages || []).filter(function (message) {
          return (message.role === 'user' || message.role === 'assistant') &&
            typeof message.content === 'string';
        }).map(function (message) {
          return { role: message.role, content: message.content };
        });
        updateTitle(conversation);
        renderMessages();
        closeDrawer();
        renderHistory();
        setStatus('Conversation loaded.', 'online');
      } catch (error) {
        setStatus(error.message, 'error');
      } finally {
        loading = false;
        setBusy(false);
      }
    }

    async function createConversation() {
      if (sending || loading || !signedIn()) return;
      loading = true;
      setBusy(false);
      try {
        const payload = await request('/api/conversations', {
          method: 'POST',
          body: '{}'
        });
        const conversation = payload.conversation;
        if (!conversation || !conversation.id) throw new Error('Could not start a new conversation.');
        activeConversationId = conversation.id;
        history = [];
        updateTitle(conversation);
        renderMessages();
        await refreshConversations();
        closeDrawer();
        setStatus('A new conversation is ready.', 'online');
        input.focus();
      } catch (error) {
        setStatus(error.message, 'error');
      } finally {
        loading = false;
        setBusy(false);
      }
    }

    async function importLegacyHistoryIfNeeded() {
      try {
        const importFlag = LEGACY_IMPORT_FLAG + ':' + window.PraxiomAuth.currentUser.uid;
        if (localStorage.getItem(importFlag) === '1') return;
        const store = window.PraxiStore;
        const legacy = store && typeof store.getPraxiomChatHistory === 'function'
          ? store.getPraxiomChatHistory() : [];
        if (!Array.isArray(legacy) || !legacy.length) {
          localStorage.setItem(importFlag, '1');
          return;
        }
        const created = await request('/api/conversations', { method: 'POST', body: '{}' });
        const conversation = created.conversation;
        if (!conversation || !conversation.id) return;
        await request('/api/conversations/' + encodeURIComponent(conversation.id) + '/import', {
          method: 'POST',
          body: JSON.stringify({ messages: legacy })
        });
        localStorage.setItem(importFlag, '1');
        await refreshConversations();
      } catch (error) {
        setStatus('Your earlier on-device chat is still saved. It could not be added to History yet.', 'error');
      }
    }

    async function initializeConversations() {
      if (!apiBase) {
        setStatus('Praxiom is not connected yet. Secure backend hosting must be configured before messages can be sent.', 'offline');
        return;
      }
      if (!window.PraxiomAuth || !window.PraxiomAuth.ready) {
        setStatus('Checking your Praxi sign-in…', 'offline');
        return;
      }
      if (!signedIn()) {
        updateAccountIdentity('');
        initializedUid = null;
        conversations = [];
        activeConversationId = null;
        history = [];
        updateTitle(null);
        renderMessages();
        renderHistory();
        setStatus('Sign in to your Praxi account to start chatting with Praxiom.', 'offline');
        setBusy(false);
        return;
      }
      const uid = window.PraxiomAuth.currentUser.uid;
      updateAccountIdentity(window.PraxiomAuth.currentUser.email || '');
      if (initializedUid === uid) return;
      initializedUid = uid;
      try {
        await importLegacyHistoryIfNeeded();
        await refreshConversations();
        if (conversations.length) {
          await loadConversation(conversations[0].id);
        } else {
          activeConversationId = null;
          history = [];
          updateTitle(null);
          renderMessages();
          setStatus('Securely signed in. Ready when you are.', 'online');
        }
      } catch (error) {
        initializedUid = null;
        setStatus(error.message, 'error');
      } finally {
        loading = false;
        setBusy(false);
      }
    }

    async function sendMessage(text) {
      const content = String(text || '').trim();
      if (!content || sending || loading || !signedIn() || !apiBase) return;
      if (!activeConversationId) {
        await createConversation();
        if (!activeConversationId) return;
      }

      const previousHistory = history.slice();
      history.push({ role: 'user', content: content });
      renderMessages(true);
      input.value = '';
      setBusy(true);
      const pending = document.createElement('div');
      pending.className = 'praxiom-thinking';
      pending.setAttribute('role', 'status');
      pending.setAttribute('aria-label', 'Praxiom is thinking');
      const thinkingLabel = document.createElement('span');
      thinkingLabel.className = 'praxiom-thinking-label';
      thinkingLabel.textContent = 'Praxiom is thinking';
      const thinkingDots = document.createElement('span');
      thinkingDots.className = 'praxiom-thinking-dots';
      thinkingDots.setAttribute('aria-hidden', 'true');
      for (let i = 0; i < 3; i += 1) {
        thinkingDots.appendChild(document.createElement('i'));
      }
      pending.append(thinkingLabel, thinkingDots);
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
        const current = conversations.find(function (item) { return item.id === activeConversationId; });
        updateTitle(current || { title: 'New chat' });
        renderMessages(true);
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

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      sendMessage(input.value);
    });

    input.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        form.requestSubmit();
      }
    });

    newChatButton.addEventListener('click', createConversation);
    menuToggle.addEventListener('click', function () {
      const opening = !drawer.classList.contains('is-open');
      setDrawerOpen(opening);
      if (opening) refreshConversations().catch(function (error) { setStatus(error.message, 'error'); });
    });
    drawerScrim.addEventListener('click', closeDrawer);
    if (historySearch) historySearch.addEventListener('input', filterHistory);
    if (settingsOpen) settingsOpen.addEventListener('click', function () { showSettings(true); });
    if (settingsBack) settingsBack.addEventListener('click', function () { showSettings(false); });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') {
        closeDrawer();
        if (!settingsView.hidden) showSettings(false);
      }
    });

    renderMessages();
    input.disabled = true;
    send.disabled = true;
    newChatButton.disabled = true;
    menuToggle.disabled = true;
    function playLoadingSequence() {
      if (!loadingScreen || !signedIn() || !page.classList.contains('is-open')) return;
      loadingScreen.hidden = false;
      if (loadingTimer) window.clearTimeout(loadingTimer);
      loadingTimer = window.setTimeout(function () {
        loadingScreen.hidden = true;
        loadingTimer = null;
      }, 1050);
    }

    window.addEventListener('praxiom-opened', function () {
      playLoadingSequence();
      initializeConversations();
    });
    window.addEventListener('praxiom-auth-state', function (event) {
      updateAccountIdentity(event.detail && event.detail.email || '');
      initializeConversations();
      if (event.detail && event.detail.signedIn && page.classList.contains('is-open')) {
        playLoadingSequence();
      }
    });
    if (window.PraxiomAuthReady) {
      window.PraxiomAuthReady.then(initializeConversations).catch(function () {
        setStatus('Could not check your Praxi sign-in. Reopen Praxi and try again.', 'error');
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
