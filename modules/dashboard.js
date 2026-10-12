// dashboard.js — Home: the "connected" surface. Today's due tasks, today's
// daily note, today's focus minutes, quick capture. De-gamified:
// simple counts only.

import { getAll, put } from './store.js';
import { el, clear, toast, navigate, todayStr } from './ui.js';
import { taskRow, focusMinutesByTask, notesByTaskMap } from './tasks.js';
import { getDailyNote, editNoteModal } from './notes.js';
import { sameLocalDay } from './timer.js';

function greeting() {
  const h = new Date().getHours();
  const part = h < 5 ? 'night' : h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening';
  return `Good ${part}, Chris`;
}

export async function renderDashboard(root) {
  clear(root);
  const rerender = () => renderDashboard(root);
  const today = todayStr();

  const [tasks, sessions, dailyNote, focusMap, noteMap] = await Promise.all([
    getAll('tasks'),
    getAll('focusSessions'),
    getDailyNote(today),
    focusMinutesByTask(),
    notesByTaskMap(),
  ]);

  const dueToday = tasks.filter((t) => t.dueDate === today && !t.done);
  const doneToday = tasks.filter((t) => t.done && t.doneAt && sameLocalDay(t.doneAt, today));
  const overdue = tasks.filter((t) => t.dueDate && t.dueDate < today && !t.done);
  const openTasks = tasks.filter((t) => !t.done);
  const focusToday = sessions
    .filter((s) => s.completed && s.startedAt && sameLocalDay(s.startedAt, today))
    .reduce((sum, s) => sum + (s.durationMin || 0), 0);

  // ----- header + stats -----
  const driveSlot = el('div', { class: 'drive-slot' });
  root.append(
    el('p', { class: 'greeting' }, greeting()),
    driveSlot,
    el('div', { class: 'stat-row' }, [
      el('button', { class: 'stat stat-btn', onclick: () => navigate('#/tasks') }, [
        el('div', { class: 'stat-value' }, openTasks.length),
        el('div', { class: 'stat-label' }, 'open tasks'),
      ]),
      el('button', { class: 'stat stat-btn', onclick: () => navigate('#/timer') }, [
        el('div', { class: 'stat-value' }, focusToday),
        el('div', { class: 'stat-label' }, 'min focused today'),
      ]),
      el('button', { class: 'stat stat-btn', onclick: () => navigate('#/tasks') }, [
        el('div', { class: 'stat-value' }, `${doneToday.length}/${doneToday.length + dueToday.length}`),
        el('div', { class: 'stat-label' }, 'tasks done today'),
      ]),
    ])
  );

  // ----- quick capture -----
  let kind = 'task';
  const input = el('input', { class: 'input', placeholder: 'Add a task for today…' });
  const kindBtn = (k, label) =>
    el('button', {
      class: 'btn seg-btn' + (kind === k ? ' active' : ''),
      onclick: (e) => {
        kind = k;
        input.placeholder = k === 'task' ? 'Add a task for today…' : 'Jot a quick note…';
        e.currentTarget.parentElement.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === e.currentTarget));
      },
    }, label);

  async function capture() {
    const text = input.value.trim();
    if (!text) return;
    if (kind === 'task') {
      await put('tasks', { title: text, dueDate: today, done: false });
      toast('Task added for today', 'success');
    } else {
      await put('notes', { title: text.length > 60 ? text.slice(0, 60) + '…' : text, body: text.length > 60 ? text : '', date: null });
      toast('Note saved', 'success');
    }
    rerender();
  }
  input.addEventListener('keydown', (e) => e.key === 'Enter' && capture());

  root.append(
    el('section', { class: 'panel' }, [
      el('h4', {}, 'Quick capture'),
      el('div', { class: 'capture-kind' }, [kindBtn('task', 'Task'), kindBtn('note', 'Note')]),
      el('div', { class: 'capture-row' }, [
        input,
        el('button', { class: 'btn btn-primary', onclick: capture }, 'Add'),
      ]),
    ])
  );

  // ----- today's tasks -----
  const todayList = [...overdue, ...dueToday];
  root.append(
    el('div', { class: 'panel-head' }, [
      el('h4', {}, 'Today'),
      el('button', { class: 'link', onclick: () => navigate('#/tasks') }, 'All tasks →'),
    ]),
    el('section', { class: 'panel' },
      todayList.length
        ? todayList.map((t) => taskRow(t, { focusMin: focusMap[t.id], linkedNotes: noteMap[t.id], onchange: rerender }))
        : [el('p', { class: 'muted small' }, doneToday.length ? 'All done for today.' : 'Nothing due today. Capture something above.')]
    )
  );

  // ----- today's daily note -----
  root.append(
    el('div', { class: 'panel-head' }, [
      el('h4', {}, 'Daily note'),
      !dailyNote &&
        el('button', { class: 'link', onclick: () => editNoteModal(null, rerender, { date: today }) }, '+ Note'),
    ]),
    dailyNote
      ? el('button', { class: 'card', onclick: () => editNoteModal(dailyNote, rerender) }, [
          el('div', { class: 'card-main' }, [
            el('h3', {}, dailyNote.title || 'Daily note'),
            dailyNote.body ? el('p', { class: 'note-body-preview' }, dailyNote.body) : null,
          ]),
        ])
      : el('section', { class: 'panel' }, [el('p', { class: 'muted small' }, 'No daily note yet — a good place for today’s plan.')]),

    // ----- focus shortcut -----
    el('button', { class: 'btn full', onclick: () => navigate('#/timer') }, focusToday ? 'Start another focus session' : 'Start a focus session')
  );

  window.OrtizDrive?.mountBar(driveSlot, { className: 'btn full drive-bar' });
}
