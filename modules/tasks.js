// tasks.js — to-do CRUD + rendering. Flat list grouped by due status.

import { getAll, put, remove, now } from './store.js';
import { el, clear, toast, navigate, openModal, todayStr, fmtDue } from './ui.js';
import { editNoteModal } from './notes.js';

const PRIORITIES = ['high', 'medium', 'low'];

const CHECK_SVG = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const FOCUS_SVG = '<svg viewBox="0 0 24 24"><circle cx="12" cy="13.5" r="7.25"/><path d="M12 9.75v3.75l2.6 1.9"/><path d="M9.75 3.25h4.5"/><path d="M12 3.25v3"/></svg>';
const NOTE_SVG = '<svg viewBox="0 0 24 24"><path d="M6 3.5h8.5L19 8v12.5H6z"/><path d="M14.5 3.5V8H19"/><path d="M9 13h6M9 16.5h4"/></svg>';

// Notes linking a given task, keyed by taskId. `note.linkedTaskId` is the
// single source of truth for the note↔task relationship — the task side is
// always derived from it, so the two can never disagree.
export async function notesByTaskMap() {
  const notes = await getAll('notes');
  const map = {};
  for (const n of notes) {
    if (!n.linkedTaskId) continue;
    (map[n.linkedTaskId] ||= []).push(n);
  }
  return map;
}

export async function getOpenTasks() {
  const tasks = await getAll('tasks');
  return tasks.filter((t) => !t.done).sort(byDueThenPriority);
}

function byDueThenPriority(a, b) {
  const da = a.dueDate || '9999';
  const db = b.dueDate || '9999';
  if (da !== db) return da < db ? -1 : 1;
  return PRIORITIES.indexOf(a.priority || 'low') - PRIORITIES.indexOf(b.priority || 'low');
}

// Minutes of completed focus per task, from focusSessions.
export async function focusMinutesByTask() {
  const sessions = await getAll('focusSessions');
  const map = {};
  for (const s of sessions) {
    if (!s.taskId || !s.completed) continue;
    map[s.taskId] = (map[s.taskId] || 0) + (s.durationMin || 0);
  }
  return map;
}

export async function toggleTask(task) {
  const done = !task.done;
  return put('tasks', { ...task, done, doneAt: done ? now() : null });
}

// One task row: check circle, title + meta pills, focus shortcut.
// `linkedNotes` (derived via notesByTaskMap) render as tappable chips so a
// task previews the notes written against it.
export function taskRow(task, { focusMin = 0, onchange, showDue = true, linkedNotes = [] } = {}) {
  const meta = [];
  if (showDue && task.dueDate) {
    const overdue = !task.done && task.dueDate < todayStr();
    meta.push(el('span', { class: 'pill' + (overdue ? ' pill-overdue' : '') }, fmtDue(task.dueDate)));
  }
  if (task.priority) meta.push(el('span', { class: `pill pill-${task.priority}` }, task.priority));
  if (focusMin > 0) meta.push(el('span', { class: 'pill pill-accent' }, `${focusMin} min focused`));
  for (const note of linkedNotes) {
    meta.push(
      el('button', {
        class: 'note-chip',
        title: 'Open linked note',
        onclick: (e) => {
          e.stopPropagation(); // don't also open the task editor
          editNoteModal(note, onchange);
        },
      }, [
        el('span', { class: 'chip-ico', html: NOTE_SVG }),
        el('span', { class: 'note-chip-title' }, note.title || 'Note'),
      ])
    );
  }

  return el('div', { class: 'task-row' + (task.done ? ' done' : '') }, [
    el('button', {
      class: 'task-check',
      'aria-label': task.done ? 'Mark not done' : 'Mark done',
      html: task.done ? CHECK_SVG : '',
      onclick: async () => {
        await toggleTask(task);
        onchange?.();
      },
    }),
    el('div', { class: 'task-main', onclick: () => editTaskModal(task, onchange) }, [
      el('span', { class: 'task-name' }, task.title),
      meta.length ? el('span', { class: 'task-meta' }, meta) : null,
    ]),
    !task.done &&
      el('button', {
        class: 'task-focus-btn',
        title: 'Start a focus session on this task',
        'aria-label': 'Focus on this task',
        html: FOCUS_SVG,
        onclick: () => navigate(`#/timer/${task.id}`),
      }),
  ]);
}

// Create/edit bottom sheet. Pass no task (or a prefill object without an id,
// e.g. { dueDate } from the calendar) to create.
export async function editTaskModal(task, onchange) {
  const isNew = !task || !task.id;
  const t = task || {};

  const notes = await getAll('notes');
  // The note currently linked to this task (source of truth: note.linkedTaskId).
  const prevNote = t.id ? notes.find((n) => n.linkedTaskId === t.id) : null;

  const title = el('input', { class: 'input', placeholder: 'What needs doing?', value: t.title || '' });
  const due = el('input', { class: 'input', type: 'date', value: t.dueDate || '' });
  const priority = el(
    'select',
    { class: 'input' },
    ['', ...PRIORITIES].map((p) =>
      el('option', { value: p, selected: (t.priority || '') === p ? 'selected' : null }, p || 'No priority')
    )
  );
  const linkedNote = el(
    'select',
    { class: 'input' },
    [
      el('option', { value: '' }, 'No linked note'),
      ...notes.map((n) =>
        el('option', { value: n.id, selected: prevNote && prevNote.id === n.id ? 'selected' : null }, n.title || '(untitled note)')
      ),
    ]
  );

  const actions = [
    !isNew &&
      el('button', {
        class: 'btn btn-danger',
        onclick: async () => {
          await remove('tasks', t.id);
          toast('Task deleted');
          m.close();
          onchange?.();
        },
      }, 'Delete'),
    el('button', { class: 'btn', onclick: () => m.close() }, 'Cancel'),
    el('button', {
      class: 'btn btn-primary',
      onclick: async () => {
        const name = title.value.trim();
        if (!name) return toast('Give the task a title', 'warn');
        const rec = await put('tasks', {
          ...t,
          title: name,
          dueDate: due.value || null,
          priority: priority.value || null,
          done: t.done || false,
        });
        // Mirror the note link onto the single source of truth. Only the
        // previously- and newly-selected notes are touched.
        const chosen = linkedNote.value;
        if (chosen !== (prevNote?.id || '')) {
          if (prevNote) await put('notes', { ...prevNote, linkedTaskId: null });
          if (chosen) {
            const cn = notes.find((n) => n.id === chosen);
            if (cn) await put('notes', { ...cn, linkedTaskId: rec.id });
          }
        }
        m.close();
        onchange?.();
      },
    }, isNew ? 'Add task' : 'Save'),
  ];

  const m = openModal(isNew ? 'New task' : 'Edit task', [
    el('label', { class: 'field-label' }, 'Title'),
    title,
    el('div', { class: 'field-row' }, [
      el('div', {}, [el('label', { class: 'field-label' }, 'Due date'), due]),
      el('div', {}, [el('label', { class: 'field-label' }, 'Priority'), priority]),
    ]),
    el('label', { class: 'field-label' }, 'Linked note'),
    linkedNote,
  ], actions);
  title.focus();
}

export async function renderTasks(root) {
  clear(root);
  const [tasks, focusMap, noteMap] = await Promise.all([
    getAll('tasks'),
    focusMinutesByTask(),
    notesByTaskMap(),
  ]);
  const rerender = () => renderTasks(root);

  const today = todayStr();
  const open = tasks.filter((t) => !t.done).sort(byDueThenPriority);
  const groups = [
    ['Overdue', open.filter((t) => t.dueDate && t.dueDate < today)],
    ['Today', open.filter((t) => t.dueDate === today)],
    ['Upcoming', open.filter((t) => t.dueDate && t.dueDate > today)],
    ['No due date', open.filter((t) => !t.dueDate)],
  ];
  const done = tasks
    .filter((t) => t.done)
    .sort((a, b) => (b.doneAt || '') < (a.doneAt || '') ? -1 : 1);

  root.append(
    el('div', { class: 'view-head-row' }, [
      el('h1', {}, 'Tasks'),
      el('button', { class: 'btn btn-primary', onclick: () => editTaskModal(null, rerender) }, '+ New task'),
    ])
  );

  if (!tasks.length) {
    root.append(
      el('div', { class: 'empty' }, [
        el('p', {}, 'No tasks yet.'),
        el('p', { class: 'muted' }, 'Capture the first one — it shows up on the calendar if you give it a due date.'),
      ])
    );
    return;
  }

  for (const [label, list] of groups) {
    if (!list.length) continue;
    root.append(
      el('h4', { class: 'group-heading' }, label),
      el('section', { class: 'panel' }, list.map((t) => taskRow(t, { focusMin: focusMap[t.id], linkedNotes: noteMap[t.id], onchange: rerender })))
    );
  }

  if (done.length) {
    root.append(
      el('h4', { class: 'group-heading' }, `Done (${done.length})`),
      el('section', { class: 'panel' }, done.slice(0, 20).map((t) => taskRow(t, { focusMin: focusMap[t.id], linkedNotes: noteMap[t.id], onchange: rerender })))
    );
  }
}
