/* =========================================================
   PRAXIOM CHAT EXPERIENCE
   The mobile app talks only to the Praxi backend. Provider
   credentials remain server-side and never enter this client.
   ========================================================= */
(function () {
  'use strict';

  const MAX_CONTEXT_MESSAGES = 12;
  const MAX_LOCAL_MESSAGES = 60;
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
    const clear = byId('praxiom-clear');
    if (!page || !list || !form || !input || !send || !status || !clear) return;

    let history = [];
    let sending = false;
    let pendingNode = null;

    const store = window.PraxiStore;
    try {
      history = store && typeof store.getPraxiomChatHistory === 'function'
        ? store.getPraxiomChatHistory() : [];
    } catch (error) { history = []; }

    function persist() {
      if (store && typeof store.savePraxiomChatHistory === 'function') {
        store.savePraxiomChatHistory(history.slice(-MAX_LOCAL_MESSAGES));
      }
    }

    function setStatus(message, mode) {
      status.classList.toggle('is-online', mode === 'online');
      status.classList.toggle('is-error', mode === 'error');
      status.querySelector('span:last-child').textContent = message;
    }

    function addBubble(message, shouldScroll) {
      const bubble = document.createElement('div');
      bubble.className = 'praxiom-message ' + message.role;
      bubble.textContent = message.content;
      bubble.setAttribute('role', 'listitem');
      list.appendChild(bubble);
      if (shouldScroll !== false) list.scrollTop = list.scrollHeight;
      return bubble;
    }

    function render() {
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
        history.forEach(function (message) { addBubble(message, false); });
      }
      list.scrollTop = list.scrollHeight;
    }

    function isSignedIn() {
      return Boolean(window.PraxiomAuth && window.PraxiomAuth.ready && window.PraxiomAuth.currentUser);
    }

    function setBusy(value) {
      sending = value;
      send.disabled = value || !apiBase || !isSignedIn();
      input.disabled = value || !apiBase || !isSignedIn();
      send.textContent = value ? 'Sending…' : 'Send';
      if (!value && isSignedIn()) input.focus();
    }

    function connectionReady() {
      if (!apiBase) {
        setStatus('Praxiom is not connected yet. Secure backend hosting must be configured before messages can be sent.', 'offline');
        input.disabled = true;
        send.disabled = true;
        return false;
      }
      if (!window.PraxiomAuth || !window.PraxiomAuth.ready) {
        setStatus('Checking your Praxi sign-in…', 'offline');
        input.disabled = true;
        send.disabled = true;
        return false;
      }
      if (!isSignedIn()) {
        setStatus('Sign in to your Praxi account to start chatting with Praxiom.', 'offline');
        input.disabled = true;
        send.disabled = true;
        return false;
      }
      if (!/^https:\/\//i.test(apiBase)) {
        setStatus('The Praxiom server address must use HTTPS before the app can connect.', 'error');
        input.disabled = true;
        send.disabled = true;
        return false;
      }
      setStatus('Securely signed in. Ready when you are.', 'online');
      input.disabled = false;
      send.disabled = false;
      return true;
    }

    async function sendMessage(text) {
      const content = String(text || '').trim();
      if (!content || sending || !connectionReady()) return;

      history.push({ role: 'user', content: content });
      history = history.slice(-MAX_LOCAL_MESSAGES);
      persist();
      render();
      input.value = '';
      setBusy(true);

      pendingNode = addBubble({ role: 'assistant pending', content: 'Praxiom is thinking…' });
      try {
        const controller = new AbortController();
        const timeout = setTimeout(function () { controller.abort(); }, 45000);
        let response;
        try {
          const idToken = await window.PraxiomAuth.getIdToken();
          response = await fetch(apiBase + '/api/chat', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': 'Bearer ' + idToken
            },
            body: JSON.stringify({ messages: history.slice(-MAX_CONTEXT_MESSAGES) }),
            signal: controller.signal
          });
        } finally {
          clearTimeout(timeout);
        }

        let payload = {};
        try { payload = await response.json(); } catch (error) { /* handled below */ }
        if (!response.ok) {
          const detail = payload && payload.error && payload.error.message;
          throw new Error(detail || 'Praxiom could not complete that request. Please try again.');
        }
        if (!payload || typeof payload.reply !== 'string' || !payload.reply.trim()) {
          throw new Error('Praxiom returned an empty response. Please try again.');
        }

        if (pendingNode) pendingNode.remove();
        pendingNode = null;
        history.push({ role: 'assistant', content: payload.reply.trim() });
        history = history.slice(-MAX_LOCAL_MESSAGES);
        persist();
        render();
        setStatus('Connected to Praxiom.', 'online');
      } catch (error) {
        if (pendingNode) pendingNode.remove();
        pendingNode = null;
        const message = error && error.name === 'AbortError'
          ? 'The request took too long. Check your connection and try again.'
          : (error && error.message ? error.message : 'Could not reach Praxiom. Please try again.');
        addBubble({ role: 'assistant', content: message });
        setStatus(message, 'error');
      } finally {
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

    clear.addEventListener('click', function () {
      if (sending) return;
      history = [];
      persist();
      render();
      setStatus(apiBase ? 'Conversation cleared. Ready when you are.' : 'Praxiom is awaiting secure backend hosting.', apiBase ? 'online' : 'offline');
    });

    render();
    connectionReady();
    window.addEventListener('praxiom-auth-state', connectionReady);
    if (window.PraxiomAuthReady) {
      window.PraxiomAuthReady.then(connectionReady).catch(connectionReady);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
