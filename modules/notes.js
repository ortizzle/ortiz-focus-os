// notes.js — freeform notes CRUD + rendering. A note can be a "daily note"
// (date set → shown on that calendar day) or linked to a task.

import { getAll, get, put, remove } from './store.js';
import { el, clear, toast, openModal, fmtDay } from './ui.js';
import { getOpenTasks } from './tasks.js';

// Chip glyphs: an open circle for a pending task, a check-circle when done.
const TASK_OPEN_SVG = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/></svg>';
const TASK_DONE_SVG = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M8.5 12.5l2.5 2.5 4.5-5"/></svg>';

export async function getDailyNote(date) {
  const notes = await getAll('notes');
  return notes.find((n) => n.date === date) || null;
}

// Create/edit bottom sheet. `preset` seeds fields for contextual creation
// (e.g. today's daily note from Home, or a note for a calendar day).
export async function editNoteModal(note, onchange, preset = {}) {
  const isNew = !note;
  const n = note || preset;

  const [openTasks, allTasks] = await Promise.all([getOpenTasks(), getAll('tasks')]);
  // Keep an already-linked task in the list even after it's completed —
  // otherwise editing the note would silently drop the link on save.
  const currentTask = n.linkedTaskId ? allTasks.find((t) => t.id === n.linkedTaskId) : null;
  const taskOptions = [...openTasks];
  if (currentTask && currentTask.done) taskOptions.push(currentTask);

  const title = el('input', { class: 'input', placeholder: 'Title', value: n.title || '' });
  const body = el('textarea', { class: 'input', rows: 6, placeholder: 'Write…' }, n.body || '');
  const date = el('input', { class: 'input', type: 'date', value: n.date || '' });
  const linkedTask = el(
    'select',
    { class: 'input' },
    [
      el('option', { value: '' }, 'Not linked to a task'),
      ...taskOptions.map((t) =>
        el('option', { value: t.id, selected: n.linkedTaskId === t.id ? 'selected' : null }, t.done ? `${t.title} (done)` : t.title)
      ),
    ]
  );

  const actions = [
    !isNew &&
      el('button', {
        class: 'btn btn-danger',
        onclick: async () => {
          await remove('notes', n.id);
          toast('Note deleted');
          m.close();
          onchange?.();
        },
      }, 'Delete'),
    el('button', { class: 'btn', onclick: () => m.close() }, 'Cancel'),
    el('button', {
      class: 'btn btn-primary',
      onclick: async () => {
        if (!title.value.trim() && !body.value.trim()) return toast('Write something first', 'warn');
        await put('notes', {
          ...n,
          title: title.value.trim(),
          body: body.value,
          date: date.value || null,
          linkedTaskId: linkedTask.value || null,
        });
        m.close();
        onchange?.();
      },
    }, isNew ? 'Add note' : 'Save'),
  ];

  const m = openModal(isNew ? 'New note' : 'Edit note', [
    title,
    body,
    el('div', { class: 'field-row' }, [
      el('div', {}, [el('label', { class: 'field-label' }, 'Daily note for (optional)'), date]),
      el('div', {}, [el('label', { class: 'field-label' }, 'Linked task (optional)'), linkedTask]),
    ]),
  ], actions);
  title.focus();
}

export async function renderNotes(root) {
  clear(root);
  const [notes, tasks] = await Promise.all([getAll('notes'), getAll('tasks')]);
  const taskById = Object.fromEntries(tasks.map((t) => [t.id, t]));
  const rerender = () => renderNotes(root);

  root.append(
    el('div', { class: 'view-head-row' }, [
      el('h1', {}, 'Notes'),
      el('button', { class: 'btn btn-primary', onclick: () => editNoteModal(null, rerender) }, '+ New note'),
    ])
  );

  if (!notes.length) {
    root.append(
      el('div', { class: 'empty' }, [
        el('p', {}, 'No notes yet.'),
        el('p', { class: 'muted' }, 'A note can stand alone, attach to a day, or link to a task.'),
      ])
    );
    return;
  }

  const sorted = [...notes].sort((a, b) => ((b.updatedAt || '') < (a.updatedAt || '') ? -1 : 1));
  root.append(
    el('div', { class: 'card-list' }, sorted.map((n) => {
      const linked = n.linkedTaskId && taskById[n.linkedTaskId];
      const footer = [];
      if (n.date) footer.push(el('span', { class: 'pill pill-accent' }, fmtDay(n.date)));
      if (linked) {
        footer.push(
          el('span', { class: 'task-chip' + (linked.done ? ' done' : '') }, [
            el('span', { class: 'chip-ico', html: linked.done ? TASK_DONE_SVG : TASK_OPEN_SVG }),
            el('span', { class: 'task-chip-title' }, linked.title || 'Task'),
          ])
        );
      }
      return el('button', { class: 'note-card', onclick: () => editNoteModal(n, rerender) }, [
        el('h3', {}, n.title || '(untitled)'),
        n.body ? el('p', { class: 'note-body-preview' }, n.body) : null,
        footer.length ? el('div', { class: 'note-footer' }, footer) : null,
      ]);
    }))
  );
}
