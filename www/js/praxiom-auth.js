/* Firebase email/password sign-in for Praxiom.
 * This client uses Firebase's public web configuration only.
 * Admin credentials and the Praxiom provider key stay on the backend.
 */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.7.0/firebase-app.js';
import {
  getAuth,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut
} from 'https://www.gstatic.com/firebasejs/12.7.0/firebase-auth.js';

(function () {
  'use strict';

  const config = window.PraxiomConfig && window.PraxiomConfig.firebase;
  const panel = document.getElementById('praxiom-auth');
  const form = document.getElementById('praxiom-auth-form');
  const emailInput = document.getElementById('praxiom-auth-email-input');
  const passwordInput = document.getElementById('praxiom-auth-password');
  const submit = document.getElementById('praxiom-auth-submit');
  const modeToggle = document.getElementById('praxiom-auth-mode');
  const status = document.getElementById('praxiom-auth-status');
  const session = document.getElementById('praxiom-auth-session');
  const signedInEmail = document.getElementById('praxiom-auth-email');
  const signOutButton = document.getElementById('praxiom-auth-signout');
  const chatContent = document.getElementById('praxiom-chat-content');

  let currentUser = null;
  let mode = 'signin';
  let ready = false;
  let resolveReady;
  const readyPromise = new Promise(resolve => { resolveReady = resolve; });

  window.PraxiomAuth = {
    get currentUser() { return currentUser; },
    get ready() { return ready; },
    async getIdToken() {
      if (!currentUser) throw new Error('Sign in to Praxi before using Praxiom.');
      return currentUser.getIdToken();
    }
  };
  window.PraxiomAuthReady = readyPromise;

  function setStatus(message, isError) {
    if (!status) return;
    status.textContent = message || '';
    status.classList.toggle('is-error', Boolean(isError));
  }

  function showMode() {
    if (!submit || !modeToggle) return;
    submit.textContent = mode === 'signin' ? 'Sign in' : 'Create account';
    modeToggle.textContent = mode === 'signin'
      ? 'New to Praxi? Create an account'
      : 'Already have an account? Sign in';
    if (passwordInput) passwordInput.autocomplete = mode === 'signin' ? 'current-password' : 'new-password';
    setStatus('', false);
  }

  function friendlyError(error) {
    const code = String(error && error.code || '');
    const messages = {
      'auth/email-already-in-use': 'An account already exists with this email. Sign in instead.',
      'auth/invalid-credential': 'Email or password is incorrect.',
      'auth/invalid-email': 'Enter a valid email address.',
      'auth/weak-password': 'Choose a password with at least 6 characters.',
      'auth/too-many-requests': 'Too many attempts. Please wait a little and try again.',
      'auth/network-request-failed': 'Could not reach Firebase. Check your internet connection.'
    };
    return messages[code] || 'Sign-in could not be completed. Please try again.';
  }

  if (!panel || !form || !emailInput || !passwordInput || !submit ||
      !modeToggle || !session || !signedInEmail || !signOutButton || !chatContent) {
    console.error('[Praxiom Auth] Required sign-in elements are missing.');
    ready = true;
    resolveReady();
    return;
  }

  if (!config || !config.apiKey || !config.projectId) {
    setStatus('Firebase sign-in is not configured yet.', true);
    ready = true;
    resolveReady();
    return;
  }

  let auth;
  try {
    auth = getAuth(initializeApp(config));
  } catch (error) {
    setStatus('Firebase could not be started. Please reopen Praxi and try again.', true);
    ready = true;
    resolveReady();
    console.error('[Praxiom Auth] Firebase initialization failed.', error);
    return;
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const email = emailInput.value.trim();
    const password = passwordInput.value;
    if (!email || !password || submit.disabled) return;

    submit.disabled = true;
    modeToggle.disabled = true;
    setStatus(mode === 'signin' ? 'Signing in…' : 'Creating your account…', false);
    try {
      if (mode === 'signin') {
        await signInWithEmailAndPassword(auth, email, password);
      } else {
        await createUserWithEmailAndPassword(auth, email, password);
      }
      passwordInput.value = '';
      setStatus('You are signed in. Praxiom is ready.', false);
    } catch (error) {
      setStatus(friendlyError(error), true);
    } finally {
      submit.disabled = false;
      modeToggle.disabled = false;
    }
  });

  modeToggle.addEventListener('click', () => {
    mode = mode === 'signin' ? 'create' : 'signin';
    showMode();
  });

  signOutButton.addEventListener('click', async () => {
    signOutButton.disabled = true;
    try {
      await signOut(auth);
      setStatus('You have signed out.', false);
    } catch (error) {
      setStatus('Could not sign out. Please try again.', true);
    } finally {
      signOutButton.disabled = false;
    }
  });

  onAuthStateChanged(auth, user => {
    currentUser = user || null;
    ready = true;
    const signedIn = Boolean(currentUser);
    panel.hidden = signedIn;
    session.hidden = !signedIn;
    chatContent.hidden = !signedIn;
    signedInEmail.textContent = signedIn ? currentUser.email || 'Praxi account' : '';
    if (!signedIn) showMode();
    window.dispatchEvent(new CustomEvent('praxiom-auth-state', {
      detail: { signedIn, email: signedIn ? currentUser.email || '' : '' }
    }));
    resolveReady();
  }, error => {
    ready = true;
    setStatus('Could not check your sign-in. Check your connection and reopen Praxi.', true);
    resolveReady();
    console.error('[Praxiom Auth] Auth state listener failed.', error);
  });

  showMode();
})();
