// app.js — boot, hash router, view switching, settings view.

import {
  initStore,
  getSettings,
  saveSettings,
  syncConfigured,
  pullFromGist,
  pushToGist,
  onSyncStatus,
  exportSnapshot,
} from './modules/store.js';
import { renderDashboard, touchStreak } from './modules/dashboard.js';
import { renderTasks } from './modules/tasks.js';
import { renderCalendar } from './modules/calendar.js';
import { renderNotes } from './modules/notes.js';
import { renderTimer, initTimer } from './modules/timer.js';
import { el, clear, toast, navigate, todayStr } from './modules/ui.js';

const view = document.getElementById('view');

// ---------- theme ----------

const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

export const ACCENTS = ['blue', 'teal', 'indigo', 'plum', 'amber'];

// Resolve the Auto/Light/Dark setting + accent to attributes on <html>.
function applyTheme() {
  const s = getSettings();
  const pref = s.theme || 'auto';
  const dark = pref === 'dark' || (pref === 'auto' && darkQuery.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.dataset.accent = ACCENTS.includes(s.accent) ? s.accent : 'blue';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', dark ? '#0f1513' : '#f7f9f8');
}

darkQuery.addEventListener('change', () => {
  if ((getSettings().theme || 'auto') === 'auto') applyTheme();
});

// Route table: hash pattern → handler. `:param` captured positionally.
const routes = [
  { re: /^#\/home$/, tab: 'home', fn: () => renderDashboard(view) },
  { re: /^#\/tasks$/, tab: 'tasks', fn: () => renderTasks(view) },
  { re: /^#\/calendar$/, tab: 'calendar', fn: () => renderCalendar(view, { mode: 'day', date: todayStr() }) },
  { re: /^#\/calendar\/(day|week)\/(\d{4}-\d{2}-\d{2})$/, tab: 'calendar', fn: (m) => renderCalendar(view, { mode: m[1], date: m[2] }) },
  { re: /^#\/notes$/, tab: 'notes', fn: () => renderNotes(view) },
  { re: /^#\/timer$/, tab: 'timer', fn: () => renderTimer(view) },
  { re: /^#\/timer\/(.+)$/, tab: 'timer', fn: (m) => renderTimer(view, { taskId: m[1] }) },
  { re: /^#\/settings$/, tab: 'settings', fn: () => renderSettings(view) },
];

function setActiveTab(tab) {
  document.querySelectorAll('.tab').forEach((t) => {
    t.classList.toggle('active', t.dataset.tab === tab);
  });
}

async function router() {
  const hash = location.hash || '#/home';
  const match = routes.find((r) => r.re.test(hash));
  if (!match) return navigate('#/home');
  setActiveTab(match.tab);
  window.scrollTo(0, 0);
  try {
    await match.fn(hash.match(match.re));
  } catch (err) {
    console.error(err);
    clear(view).append(el('p', { class: 'empty' }, `Something broke: ${err.message}`));
  }
}

// ---------- Settings view ----------

function renderSettings(root) {
  clear(root);
  const s = getSettings();

  const gistToken = el('input', { class: 'input', type: 'password', placeholder: 'GitHub token (gist scope)', value: s.gistToken || '' });
  const gistId = el('input', { class: 'input', placeholder: 'Gist ID', value: s.gistId || '' });

  const status = el('span', { class: 'sync-dot ' + (syncConfigured() ? 'on' : 'off') });
  const statusText = el('span', { class: 'muted' }, syncConfigured() ? 'Sync configured' : 'Local-only (no sync)');

  const themePref = s.theme || 'auto';
  const themeBtn = (value, label) =>
    el('button', {
      class: 'btn seg-btn' + (themePref === value ? ' active' : ''),
      onclick: () => {
        saveSettings({ theme: value });
        applyTheme();
        renderSettings(root);
      },
    }, label);

  root.append(
    el('header', { class: 'view-head' }, [el('h1', {}, 'Settings')]),

    el('section', { class: 'panel' }, [
      el('h4', {}, 'Appearance'),
      el('div', { class: 'seg' }, [
        themeBtn('auto', 'Auto'),
        themeBtn('light', 'Light'),
        themeBtn('dark', 'Dark'),
      ]),
      el('label', { class: 'field-label' }, 'Accent color'),
      el('div', { class: 'accent-row' }, ACCENTS.map((a) =>
        el('button', {
          class: 'accent-dot accent-' + a + ((s.accent || 'blue') === a ? ' active' : ''),
          title: a,
          onclick: () => {
            saveSettings({ accent: a });
            applyTheme();
            renderSettings(root);
          },
        })
      )),
      el('p', { class: 'muted small' }, 'Auto follows your device\'s light/dark setting. Accent recolors the whole app.'),
    ]),

    el('section', { class: 'panel' }, [
      el('h4', {}, 'Gist sync (optional)'),
      el('div', { class: 'sync-status' }, [status, statusText]),
      el('label', { class: 'field-label' }, 'GitHub token (gist scope)'),
      gistToken,
      el('label', { class: 'field-label' }, 'Gist ID'),
      gistId,
      el('p', { class: 'muted small' }, 'Leave blank to run fully local. When set, your data mirrors to a private Gist and merges across devices.'),
    ]),

    el('div', { class: 'settings-actions' }, [
      el('button', { class: 'btn btn-primary', onclick: onSave }, 'Save'),
      el('button', { class: 'btn', onclick: onSyncNow, disabled: syncConfigured() ? null : 'disabled' }, 'Sync now'),
      el('button', { class: 'btn', onclick: onExport }, 'Export JSON'),
    ]),

    // ----- the rest of the suite (same origin, so the Home OS hub can read
    // this app's data right on this device) -----
    el('section', { class: 'panel' }, [
      el('h4', {}, 'Ortiz OS'),
      el('p', { class: 'muted small' }, 'Sister apps. The suite hub (in Home OS) shows your whole day — learning, focus, and home — in one place.'),
      el('div', { class: 'settings-actions' }, [
        el('button', { class: 'btn btn-primary', onclick: () => (location.href = '/ortiz-home-os/#/hub') }, 'Suite hub'),
        el('button', { class: 'btn', onclick: () => (location.href = '/deep-learning-os/') }, 'Learning OS →'),
        el('button', { class: 'btn', onclick: () => (location.href = '/ortiz-home-os/') }, 'Home OS →'),
      ]),
    ])
  );

  async function onSave() {
    saveSettings({
      gistToken: gistToken.value.trim(),
      gistId: gistId.value.trim(),
    });
    toast('Settings saved', 'success');
    renderSettings(root);
  }

  async function onSyncNow() {
    if (!syncConfigured()) return;
    toast('Syncing…');
    await pullFromGist();
    await pushToGist();
    toast('Synced', 'success');
  }

  async function onExport() {
    const snapshot = await exportSnapshot();
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = el('a', { href: url, download: 'ortiz-focus-os-backup.json' });
    a.click();
    URL.revokeObjectURL(url);
  }
}

// ---------- boot ----------

async function boot() {
  applyTheme();

  // Register the service worker FIRST: even if the rest of boot crashes,
  // the browser can still pick up a fixed version on the next load.
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('SW failed', e));
  }

  // Reflect sync status in the header dot.
  onSyncStatus((st) => {
    const dot = document.getElementById('header-sync');
    if (dot) dot.className = 'header-sync ' + st;
  });

  // A storage failure must degrade, never blank the app.
  try {
    await initStore();
    await touchStreak();
    await initTimer(); // settles a session that finished while the app was closed
  } catch (err) {
    console.error('initStore failed', err);
    toast(`Storage error — some data may be unavailable (${err?.message || err})`, 'error');
  }

  window.addEventListener('hashchange', router);
  await router();
}

boot();
