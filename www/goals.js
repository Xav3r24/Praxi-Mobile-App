/* =========================================================
   PRAXI GOALS — UNIFIED DAILY + SEASONAL EXPERIENCE
   Seasonal goals are stored through PraxiStore. Daily goals
   remain owned by the existing daily-goals.js implementation.
   ========================================================= */
(function () {
  'use strict';

  const $ = (selector, root) => (root || document).querySelector(selector);
  const $$ = (selector, root) => Array.from((root || document).querySelectorAll(selector));
  const list = $('#seasonal-goals-list');
  const dialog = $('#seasonal-goal-dialog');
  const form = $('#seasonal-goal-form');
  const startInput = $('#seasonal-goal-start');
  const endInput = $('#seasonal-goal-end');
  const durationInput = $('#seasonal-goal-duration');
  const filterInput = $('#seasonal-goal-filter');
  const modeButtons = $$('.goals-mode-tab');
  const dailyView = $('#goals-daily-view');
  const seasonalView = $('#goals-seasonal-view');
  const overviewDaily = $('#goals-overview-daily');
  const overviewSeasonal = $('#goals-overview-seasonal');
  const overviewDailyBar = $('#goals-overview-daily-bar');
  const overviewSeasonalBar = $('#goals-overview-seasonal-bar');

  if (!list || !dialog || !form || !window.PraxiStore) return;

  let goals = [];
  let filter = 'active';
  let currentMode = 'daily';
  let editingId = null;

  function localDateString(date) {
    const value = date instanceof Date ? date : new Date(date);
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');
    return year + '-' + month + '-' + day;
  }

  function today() {
    return localDateString(new Date());
  }

  function parseDate(value) {
    if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const parts = value.split('-').map(Number);
    const date = new Date(parts[0], parts[1] - 1, parts[2]);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  function formatDate(value) {
    const date = parseDate(value);
    return date ? date.toLocaleDateString(undefined, {
      day: 'numeric', month: 'short', year: 'numeric'
    }) : 'Date not set';
  }

  function addMonthsAsEndDate(start, months) {
    const date = parseDate(start);
    if (!date || !months) return '';
    const end = new Date(date.getFullYear(), date.getMonth() + months, 0);
    return localDateString(end);
  }

  function escapeText(value) {
    return String(value == null ? '' : value);
  }

  function normalizeGoal(goal) {
    const source = goal && typeof goal === 'object' ? goal : {};
    return {
      id: String(source.id || ('seasonal-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8))),
      title: escapeText(source.title).trim(),
      description: escapeText(source.description),
      category: source.category || 'personal',
      duration: source.duration || 'custom',
      startDate: source.startDate || today(),
      endDate: source.endDate || '',
      priority: source.priority || 'normal',
      status: ['active', 'paused', 'completed', 'archived'].includes(source.status) ? source.status : 'active',
      milestones: Array.isArray(source.milestones) ? source.milestones.map((item, index) => ({
        id: String(item && item.id || ('milestone-' + index + '-' + Date.now())),
        title: escapeText(item && item.title).trim(),
        completed: !!(item && item.completed),
        completedAt: item && item.completedAt || null
      })).filter(item => item.title) : [],
      createdAt: source.createdAt || new Date().toISOString(),
      updatedAt: source.updatedAt || source.createdAt || new Date().toISOString(),
      completedAt: source.completedAt || null
    };
  }

  function progressFor(goal) {
    const milestones = goal.milestones || [];
    if (!milestones.length) return goal.status === 'completed' ? 100 : 0;
    const completed = milestones.filter(item => item.completed).length;
    return Math.round(completed / milestones.length * 100);
  }

  function statusFor(goal) {
    if (goal.status === 'completed' || goal.status === 'paused' || goal.status === 'archived') return goal.status;
    if (goal.startDate && goal.startDate > today()) return 'upcoming';
    if (goal.endDate && goal.endDate < today()) return 'overdue';
    return 'active';
  }

  async function persist() {
    goals = goals.map(normalizeGoal);
    await window.PraxiStore.ready();
    window.PraxiStore.saveSeasonalGoals(goals);
    render();
  }

  function record(type, goal, details) {
    try {
      if (window.PraxiStore && typeof window.PraxiStore.recordMoment === 'function') {
        window.PraxiStore.recordMoment(type, Object.assign({
          goalId: goal.id,
          title: goal.title,
          goalType: 'seasonal'
        }, details || {}));
      }
    } catch (error) {
      console.warn('[goals] Could not record activity', error);
    }
  }

  function updateOverview(dailyProgress) {
    // Daily Goals is backed by the native bridge. Use the exact counts
    // emitted by its working progress calculation, never a parallel store.
    const daily = dailyProgress && Number.isFinite(dailyProgress.total)
      ? dailyProgress : null;
    const active = goals.filter(goal => ['active', 'paused'].includes(goal.status));
    const seasonalPercent = active.length
      ? Math.round(active.reduce((sum, goal) => sum + progressFor(goal), 0) / active.length)
      : 0;

    if (overviewDaily && daily) {
      overviewDaily.textContent = daily.total
        ? daily.completed + ' of ' + daily.total : 'No goals yet';
    }
    if (overviewSeasonal) overviewSeasonal.textContent = active.length
      ? active.length + ' active · ' + seasonalPercent + '% avg.'
      : 'No active goals';
    if (overviewDailyBar && daily) {
      overviewDailyBar.style.width = daily.percentage + '%';
      overviewDailyBar.classList.toggle('is-empty', daily.percentage === 0);
    }
    if (overviewSeasonalBar) {
      overviewSeasonalBar.style.width = seasonalPercent + '%';
      overviewSeasonalBar.classList.toggle('is-empty', seasonalPercent === 0);
    }
  }

  function makeEmptyState(title, message) {
    const wrapper = document.createElement('div');
    wrapper.className = 'seasonal-empty-state';
    const heading = document.createElement('strong');
    heading.textContent = title;
    const copy = document.createElement('p');
    copy.textContent = message;
    wrapper.append(heading, copy);
    return wrapper;
  }

  function renderMilestones(goal, container) {
    const heading = document.createElement('div');
    heading.className = 'seasonal-milestone-heading';
    const label = document.createElement('strong');
    label.textContent = 'Milestones';
    const count = document.createElement('span');
    const done = goal.milestones.filter(item => item.completed).length;
    count.textContent = done + ' / ' + goal.milestones.length;
    heading.append(label, count);
    container.appendChild(heading);

    if (!goal.milestones.length) {
      const note = document.createElement('p');
      note.className = 'seasonal-no-milestones';
      note.textContent = 'Add milestones to break this goal into manageable steps.';
      container.appendChild(note);
    } else {
      const items = document.createElement('div');
      items.className = 'seasonal-milestone-list';
      goal.milestones.forEach(milestone => {
        const row = document.createElement('label');
        row.className = 'seasonal-milestone' + (milestone.completed ? ' is-complete' : '');
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.checked = milestone.completed;
        checkbox.disabled = goal.status === 'archived';
        checkbox.addEventListener('change', async () => {
          const current = goals.find(item => item.id === goal.id);
          const target = current && current.milestones.find(item => item.id === milestone.id);
          if (!target || current.status === 'archived') return;
          target.completed = checkbox.checked;
          target.completedAt = checkbox.checked ? new Date().toISOString() : null;
          current.updatedAt = new Date().toISOString();
          const allDone = current.milestones.length > 0 && current.milestones.every(item => item.completed);
          if (allDone) {
            current.status = 'completed';
            current.completedAt = new Date().toISOString();
            record('seasonal.goal.completed', current, { milestoneCount: current.milestones.length });
          } else if (current.status === 'completed') {
            current.status = 'active';
            current.completedAt = null;
          }
          if (checkbox.checked) record('seasonal.milestone.completed', current, { milestoneId: milestone.id, milestoneTitle: milestone.title });
          await persist();
        });
        const text = document.createElement('span');
        text.textContent = milestone.title;
        row.append(checkbox, text);
        items.appendChild(row);
      });
      container.appendChild(items);
    }

    if (!['completed', 'archived'].includes(goal.status)) {
      const addRow = document.createElement('form');
      addRow.className = 'seasonal-add-milestone';
      const input = document.createElement('input');
      input.type = 'text';
      input.maxLength = 100;
      input.placeholder = 'Add a milestone...';
      input.setAttribute('aria-label', 'New milestone');
      const button = document.createElement('button');
      button.type = 'submit';
      button.textContent = 'Add';
      addRow.append(input, button);
      addRow.addEventListener('submit', async event => {
        event.preventDefault();
        const title = input.value.trim();
        if (!title) return;
        goal.milestones.push({
          id: 'milestone-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
          title,
          completed: false,
          completedAt: null
        });
        goal.updatedAt = new Date().toISOString();
        await persist();
      });
      container.appendChild(addRow);
    }
  }

  function renderCard(goal) {
    const card = document.createElement('article');
    card.className = 'seasonal-goal-card';
    card.dataset.goalId = goal.id;
    const status = statusFor(goal);
    const top = document.createElement('div');
    top.className = 'seasonal-goal-top';
    const category = document.createElement('span');
    category.className = 'seasonal-goal-category';
    category.textContent = goal.category.replace(/-/g, ' ');
    const statusBadge = document.createElement('span');
    statusBadge.className = 'seasonal-status seasonal-status-' + status;
    statusBadge.textContent = status.charAt(0).toUpperCase() + status.slice(1);
    top.append(category, statusBadge);

    const title = document.createElement('h3');
    title.textContent = goal.title;
    const description = document.createElement('p');
    description.className = 'seasonal-goal-description';
    description.textContent = goal.description || 'A meaningful goal, one step at a time.';
    const dates = document.createElement('div');
    dates.className = 'seasonal-goal-dates';
    dates.textContent = formatDate(goal.startDate) + '  ·  ' + formatDate(goal.endDate);

    const progressWrap = document.createElement('div');
    progressWrap.className = 'seasonal-progress-wrap';
    const progressLabel = document.createElement('div');
    progressLabel.className = 'seasonal-progress-label';
    const progressText = document.createElement('span');
    progressText.textContent = 'Progress';
    const progressValue = document.createElement('strong');
    progressValue.textContent = progressFor(goal) + '%';
    progressLabel.append(progressText, progressValue);
    const track = document.createElement('div');
    track.className = 'seasonal-progress-track';
    const fill = document.createElement('div');
    fill.className = 'seasonal-progress-fill';
    fill.style.width = progressFor(goal) + '%';
    track.appendChild(fill);
    progressWrap.append(progressLabel, track);

    const details = document.createElement('details');
    details.className = 'seasonal-goal-details';
    const summary = document.createElement('summary');
    summary.textContent = 'View milestones and actions';
    const body = document.createElement('div');
    body.className = 'seasonal-goal-detail-body';
    renderMilestones(goal, body);
    details.append(summary, body);

    const actions = document.createElement('div');
    actions.className = 'seasonal-goal-actions';
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'seasonal-action-secondary';
    edit.textContent = 'Edit';
    edit.addEventListener('click', () => openDialog(goal));
    if (goal.status !== 'archived') actions.appendChild(edit);

    if (goal.status === 'active' || goal.status === 'paused') {
      const pause = document.createElement('button');
      pause.type = 'button';
      pause.className = 'seasonal-action-secondary';
      pause.textContent = goal.status === 'paused' ? 'Resume' : 'Pause';
      pause.addEventListener('click', async () => {
        goal.status = goal.status === 'paused' ? 'active' : 'paused';
        goal.updatedAt = new Date().toISOString();
        await persist();
      });
      actions.appendChild(pause);
    }
    if (goal.status === 'archived') {
      const restore = document.createElement('button');
      restore.type = 'button';
      restore.className = 'seasonal-action-secondary';
      restore.textContent = 'Restore';
      restore.addEventListener('click', async () => {
        goal.status = 'active';
        goal.updatedAt = new Date().toISOString();
        await persist();
      });
      actions.appendChild(restore);
    } else {
      const archive = document.createElement('button');
      archive.type = 'button';
      archive.className = 'seasonal-action-secondary';
      archive.textContent = 'Archive';
      archive.addEventListener('click', async () => {
        goal.status = 'archived';
        goal.updatedAt = new Date().toISOString();
        await persist();
      });
      actions.appendChild(archive);
    }
    if (!goal.milestones.length && !['completed', 'archived'].includes(goal.status)) {
      const complete = document.createElement('button');
      complete.type = 'button';
      complete.className = 'seasonal-action-primary';
      complete.textContent = 'Mark complete';
      complete.addEventListener('click', async () => {
        goal.status = 'completed';
        goal.completedAt = new Date().toISOString();
        goal.updatedAt = new Date().toISOString();
        record('seasonal.goal.completed', goal);
        await persist();
      });
      actions.appendChild(complete);
    }

    card.append(top, title, description, dates, progressWrap, details, actions);
    return card;
  }

  function render() {
    if (!list) return;
    list.replaceChildren();
    const visible = goals.filter(goal => {
      const status = statusFor(goal);
      if (filter === 'all') return goal.status !== 'archived';
      if (filter === 'active') return ['active', 'upcoming', 'paused', 'overdue'].includes(status);
      if (filter === 'completed') return goal.status === 'completed';
      if (filter === 'archived') return goal.status === 'archived';
      return true;
    }).sort((a, b) => String(a.endDate).localeCompare(String(b.endDate)));

    if (!visible.length) {
      const empty = filter === 'completed'
        ? makeEmptyState('No completed seasonal goals yet', 'Your completed long-term goals will be collected here.')
        : filter === 'archived'
          ? makeEmptyState('Nothing archived', 'Goals you archive will remain available here.')
          : makeEmptyState('Give a bigger goal a place to grow', 'Create a goal that matters beyond today, then break it into milestones you can work through.');
      list.appendChild(empty);
    } else {
      visible.forEach(goal => list.appendChild(renderCard(goal)));
    }
    updateOverview();
  }

  function setMode(mode) {
    currentMode = mode === 'seasonal' ? 'seasonal' : 'daily';
    modeButtons.forEach(button => {
      const active = button.dataset.goalsView === currentMode;
      button.classList.toggle('active', active);
      button.setAttribute('aria-selected', String(active));
    });
    if (dailyView) dailyView.hidden = currentMode !== 'daily';
    if (seasonalView) seasonalView.hidden = currentMode !== 'seasonal';
  }

  function openDialog(goal) {
    editingId = goal ? goal.id : null;
    form.reset();
    const source = goal ? normalizeGoal(goal) : null;
    $('#seasonal-goal-title').value = source ? source.title : '';
    $('#seasonal-goal-description').value = source ? source.description : '';
    $('#seasonal-goal-category').value = source ? source.category : 'personal';
    $('#seasonal-goal-priority').value = source ? source.priority : 'normal';
    startInput.value = source ? source.startDate : today();
    durationInput.value = source ? source.duration : 'monthly';
    endInput.value = source ? source.endDate : addMonthsAsEndDate(today(), 1);
    $('#seasonal-goal-milestones').value = source
      ? source.milestones.map(item => item.title).join('\n') : '';
    $('#seasonal-goal-dialog-title').textContent = source ? 'Edit seasonal goal' : 'Create a seasonal goal';
    $('.seasonal-dialog-submit').textContent = source ? 'Save changes' : 'Create goal';
    $('#seasonal-goal-form-status').textContent = '';
    dialog.hidden = false;
    document.body.classList.add('goals-dialog-open');
    $('#seasonal-goal-title').focus();
  }

  function closeDialog() {
    dialog.hidden = true;
    document.body.classList.remove('goals-dialog-open');
    form.reset();
    editingId = null;
  }

  function updateSuggestedEnd() {
    const months = { monthly: 1, quarterly: 3, 'half-yearly': 6, yearly: 12 };
    const count = months[durationInput.value];
    if (count) endInput.value = addMonthsAsEndDate(startInput.value, count);
  }

  modeButtons.forEach(button => button.addEventListener('click', () => setMode(button.dataset.goalsView)));
  $('#create-seasonal-goal').addEventListener('click', openDialog);
  $('#seasonal-goal-cancel').addEventListener('click', closeDialog);
  $('#seasonal-goal-close').addEventListener('click', closeDialog);
  dialog.addEventListener('click', event => { if (event.target === dialog) closeDialog(); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && !dialog.hidden) closeDialog(); });
  durationInput.addEventListener('change', updateSuggestedEnd);
  startInput.addEventListener('change', updateSuggestedEnd);
  if (filterInput) filterInput.addEventListener('change', () => { filter = filterInput.value; render(); });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const title = $('#seasonal-goal-title').value.trim();
    const startDate = startInput.value;
    const endDate = endInput.value;
    if (!title || !parseDate(startDate) || !parseDate(endDate) || endDate < startDate) {
      $('#seasonal-goal-form-status').textContent = 'Add a title and choose a valid date range.';
      return;
    }
    const milestones = $('#seasonal-goal-milestones').value
      .split(/\r?\n/).map(value => value.trim()).filter(Boolean)
      .map((value, index) => ({
        id: 'milestone-' + Date.now() + '-' + index,
        title: value,
        completed: false,
        completedAt: null
      }));
    if (editingId) {
      const existing = goals.find(item => item.id === editingId);
      if (!existing) {
        $('#seasonal-goal-form-status').textContent = 'This goal could not be found. Please close and try again.';
        return;
      }
      const oldMilestones = existing.milestones || [];
      const updatedMilestones = milestones.map(item => {
        const previous = oldMilestones.find(old => old.title.toLowerCase() === item.title.toLowerCase());
        return previous ? Object.assign({}, item, {
          id: previous.id,
          completed: previous.completed,
          completedAt: previous.completedAt
        }) : item;
      });
      Object.assign(existing, {
        title,
        description: $('#seasonal-goal-description').value.trim(),
        category: $('#seasonal-goal-category').value,
        duration: durationInput.value,
        startDate,
        endDate,
        priority: $('#seasonal-goal-priority').value,
        milestones: updatedMilestones,
        updatedAt: new Date().toISOString()
      });
      if (existing.status === 'completed' && updatedMilestones.some(item => !item.completed)) {
        existing.status = 'active';
        existing.completedAt = null;
      }
      record('seasonal.goal.updated', existing);
    } else {
      const goal = normalizeGoal({
        id: 'seasonal-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8),
        title,
        description: $('#seasonal-goal-description').value.trim(),
        category: $('#seasonal-goal-category').value,
        duration: durationInput.value,
        startDate,
        endDate,
        priority: $('#seasonal-goal-priority').value,
        status: 'active',
        milestones
      });
      goals.unshift(goal);
      record('seasonal.goal.created', goal, { milestoneCount: milestones.length });
    }
    await persist();
    closeDialog();
    setMode('seasonal');
  });

  async function initialize() {
    try {
      await window.PraxiStore.ready();
      goals = window.PraxiStore.getSeasonalGoals().map(normalizeGoal);
      render();
      setMode('daily');
    } catch (error) {
      console.error('[goals] Could not initialize seasonal goals', error);
      list.replaceChildren(makeEmptyState('Goals could not be loaded', 'Please close and reopen Praxi. Your existing daily goals have not been changed.'));
    }
  }

  window.addEventListener('praxi:daily-goals-updated', event => updateOverview(event.detail));
  initialize();
  window.PraxiGoals = Object.freeze({
    refresh: initialize,
    setMode,
    refreshOverview: updateOverview,
    getSeasonalGoals: () => goals.map(goal => Object.assign({}, goal))
  });
})();