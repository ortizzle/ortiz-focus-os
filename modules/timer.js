// timer.js — Pomodoro-style focus timer + session logging.
//
// The engine is module-scoped and its state lives in localStorage, so a
// running session survives view switches AND page reloads. Completion is
// wall-clock based (endsAt timestamp), not tick-counting — a backgrounded
// tab that throttles setInterval still completes on time.

import { getAll, get, put, getProfile, saveProfile, now } from './store.js';
import { el, clear, toast, openModal, todayStr } from './ui.js';
import { getOpenTasks } from './tasks.js';

const TIMER_KEY = 'ofos.timer';
const PRESETS = [15, 25, 45];
const DEFAULT_MIN = 25;

function getState() {
  try {
    return JSON.parse(localStorage.getItem(TIMER_KEY));
  } catch {
    return null;
  }
}

function setState(state) {
  if (state) localStorage.setItem(TIMER_KEY, JSON.stringify(state));
  else localStorage.removeItem(TIMER_KEY);
}

function remainingMs(state) {
  if (!state) return 0;
  if (state.status === 'paused') return state.remainingMs;
  return Math.max(0, state.endsAt - Date.now());
}

function fmtMs(ms) {
  const total = Math.round(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

// ---------- engine ----------

let ticking = null;
let onRenderedTick = null; // view hook: refresh ring/time when mounted

async function completeSession(state) {
  setState(null);
  await put('focusSessions', {
    taskId: state.taskId || null,
    startedAt: state.startedAt,
    durationMin: state.durationMin,
    completed: true,
  });
  const profile = await getProfile();
  await saveProfile({ ...profile, totalFocusMinutes: (profile.totalFocusMinutes || 0) + state.durationMin });
  toast(`Focus session done — ${state.durationMin} min logged`, 'success');
  onRenderedTick?.();
}

function tick() {
  const state = getState();
  if (!state || state.status !== 'running') return;
  if (Date.now() >= state.endsAt) {
    completeSession(state);
    return;
  }
  onRenderedTick?.();
}

// Called once at boot. Also settles a session that finished while the
// app was closed (endsAt already in the past → log it now).
export async function initTimer() {
  const state = getState();
  if (state && state.status === 'running' && Date.now() >= state.endsAt) {
    await completeSession(state);
  }
  if (!ticking) ticking = setInterval(tick, 1000);
}

function startTimer({ durationMin, taskId }) {
  setState({
    status: 'running',
    durationMin,
    taskId: taskId || null,
    startedAt: now(),
    endsAt: Date.now() + durationMin * 60_000,
  });
}

function pauseTimer() {
  const state = getState();
  if (!state || state.status !== 'running') return;
  setState({ ...state, status: 'paused', remainingMs: remainingMs(state) });
}

function resumeTimer() {
  const state = getState();
  if (!state || state.status !== 'paused') return;
  setState({ ...state, status: 'running', endsAt: Date.now() + state.remainingMs, remainingMs: undefined });
}

// ---------- view ----------

export async function renderTimer(root, { taskId } = {}) {
  clear(root);
  onRenderedTick = null;
  const rerender = () => renderTimer(root, { taskId });

  const [openTasks, sessions, allTasks] = await Promise.all([
    getOpenTasks(),
    getAll('focusSessions'),
    getAll('tasks'),
  ]);
  const taskById = Object.fromEntries(allTasks.map((t) => [t.id, t]));

  root.append(el('div', { class: 'view-head' }, [el('h1', {}, 'Focus')]));

  const state = getState();
  const wrap = el('div', { class: 'timer-wrap' });
  root.append(wrap);

  if (state) {
    // ----- active session: ring + controls -----
    const time = el('span', { class: 'timer-time' }, fmtMs(remainingMs(state)));
    const ring = el('div', { class: 'timer-ring' }, [
      time,
      state.taskId && taskById[state.taskId]
        ? el('span', { class: 'timer-task-label' }, taskById[state.taskId].title)
        : el('span', { class: 'timer-task-label' }, 'Unassigned focus'),
    ]);
    const updateRing = () => {
      const s = getState();
      if (!s) return rerender(); // session completed → back to setup + log
      const rem = remainingMs(s);
      time.textContent = fmtMs(rem);
      const pct = 100 * (1 - rem / (s.durationMin * 60_000));
      ring.style.setProperty('--p', pct.toFixed(2));
    };
    updateRing();
    onRenderedTick = updateRing;

    wrap.append(
      ring,
      el('div', { class: 'timer-controls' }, [
        state.status === 'running'
          ? el('button', { class: 'btn', onclick: () => { pauseTimer(); rerender(); } }, 'Pause')
          : el('button', { class: 'btn btn-primary', onclick: () => { resumeTimer(); rerender(); } }, 'Resume'),
        el('button', {
          class: 'btn',
          onclick: () =>
            confirmAbandon(() => {
              setState(null);
              rerender();
            }),
        }, 'Stop'),
      ])
    );
  } else {
    // ----- setup: duration + optional task target -----
    let duration = DEFAULT_MIN;
    const customInput = el('input', { class: 'input', type: 'number', min: 1, max: 180, placeholder: '25' });
    const presetBtns = PRESETS.map((min) =>
      el('button', {
        class: 'btn seg-btn' + (min === duration ? ' active' : ''),
        onclick: (e) => {
          duration = min;
          customInput.value = '';
          presetBtns.forEach((b) => b.classList.toggle('active', b === e.currentTarget));
        },
      }, `${min} min`)
    );
    customInput.addEventListener('input', () => {
      const v = parseInt(customInput.value, 10);
      if (v > 0) {
        duration = Math.min(v, 180);
        presetBtns.forEach((b) => b.classList.remove('active'));
      }
    });

    const taskSelect = el(
      'select',
      { class: 'input' },
      [
        el('option', { value: '' }, 'No task — just focus'),
        ...openTasks.map((t) =>
          el('option', { value: t.id, selected: t.id === taskId ? 'selected' : null }, t.title)
        ),
      ]
    );

    wrap.append(
      el('div', { class: 'timer-ring' }, [el('span', { class: 'timer-time' }, `${DEFAULT_MIN}:00`)]),
      el('div', { class: 'timer-setup panel' }, [
        el('label', { class: 'field-label' }, 'Duration'),
        el('div', { class: 'preset-row' }, presetBtns),
        el('div', { class: 'custom-min' }, [customInput, el('span', { class: 'muted small' }, 'custom minutes')]),
        el('label', { class: 'field-label', style: 'margin-top: 12px' }, 'Focus on'),
        taskSelect,
        el('button', {
          class: 'btn btn-primary full',
          style: 'margin-top: 12px',
          onclick: () => {
            startTimer({ durationMin: duration, taskId: taskSelect.value || null });
            rerender();
          },
        }, 'Start focus session'),
      ])
    );

    // live preview of the chosen duration on the idle ring
    const idleTime = wrap.querySelector('.timer-time');
    const refreshIdle = () => (idleTime.textContent = `${duration}:00`);
    presetBtns.forEach((b) => b.addEventListener('click', refreshIdle));
    customInput.addEventListener('input', refreshIdle);
  }

  // ----- today's sessions -----
  const today = todayStr();
  const todays = sessions
    .filter((s) => s.completed && (s.startedAt || '').length && sameLocalDay(s.startedAt, today))
    .sort((a, b) => ((b.startedAt || '') < (a.startedAt || '') ? -1 : 1));
  const totalToday = todays.reduce((sum, s) => sum + (s.durationMin || 0), 0);

  root.append(
    el('h4', { class: 'group-heading' }, `Today · ${totalToday} min focused`),
    el('section', { class: 'panel' },
      todays.length
        ? todays.map((s) =>
            el('div', { class: 'session-row' }, [
              el('span', { class: 'session-task' }, s.taskId && taskById[s.taskId] ? taskById[s.taskId].title : 'Unassigned'),
              el('span', { class: 'pill pill-accent' }, `${s.durationMin} min`),
            ])
          )
        : [el('p', { class: 'muted small' }, 'No sessions yet today.')]
    )
  );
}

export function sameLocalDay(iso, dayStr) {
  const d = new Date(iso);
  const local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return local === dayStr;
}

function confirmAbandon(onConfirm) {
  const m = openModal('Stop this session?', [
    el('p', { class: 'muted', style: 'margin: 0 0 8px' }, 'Stopped sessions are not logged — only completed ones count.'),
  ], [
    el('button', { class: 'btn', onclick: () => m.close() }, 'Keep going'),
    el('button', { class: 'btn btn-danger', onclick: () => { m.close(); onConfirm(); } }, 'Stop session'),
  ]);
}
