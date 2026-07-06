// calendar.js — day and week views. Shows tasks by due date, manual
// time-blocked events, and the day's daily note. Month view: not in v1.

import { getAll, put, remove } from './store.js';
import { el, clear, toast, navigate, openModal, todayStr, addDays, parseDate, dateStr, fmtDay } from './ui.js';
import { taskRow, focusMinutesByTask, editTaskModal, notesByTaskMap } from './tasks.js';
import { getDailyNote, editNoteModal } from './notes.js';

function fmtTime(t) {
  // "14:30" → "2:30 PM"
  const [h, m] = t.split(':').map(Number);
  const ampm = h >= 12 ? 'PM' : 'AM';
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${ampm}`;
}

function eventTimeLabel(ev) {
  if (ev.allDay || !ev.startTime) return 'All day';
  return ev.endTime ? `${fmtTime(ev.startTime)}–${fmtTime(ev.endTime)}` : fmtTime(ev.startTime);
}

// Create/edit bottom sheet for a time-blocked event.
export function editEventModal(event, date, onchange) {
  const isNew = !event;
  const ev = event || { date };

  const title = el('input', { class: 'input', placeholder: 'Event title', value: ev.title || '' });
  const dateInput = el('input', { class: 'input', type: 'date', value: ev.date || date });
  const start = el('input', { class: 'input', type: 'time', value: ev.startTime || '' });
  const end = el('input', { class: 'input', type: 'time', value: ev.endTime || '' });
  const allDay = el('input', { type: 'checkbox', checked: ev.allDay ? 'checked' : null });
  const timesRow = el('div', { class: 'field-row' }, [
    el('div', {}, [el('label', { class: 'field-label' }, 'Start'), start]),
    el('div', {}, [el('label', { class: 'field-label' }, 'End'), end]),
  ]);
  allDay.addEventListener('change', () => {
    timesRow.style.display = allDay.checked ? 'none' : '';
  });
  if (ev.allDay) timesRow.style.display = 'none';

  const actions = [
    !isNew &&
      el('button', {
        class: 'btn btn-danger',
        onclick: async () => {
          await remove('events', ev.id);
          toast('Event deleted');
          m.close();
          onchange?.();
        },
      }, 'Delete'),
    el('button', { class: 'btn', onclick: () => m.close() }, 'Cancel'),
    el('button', {
      class: 'btn btn-primary',
      onclick: async () => {
        if (!title.value.trim()) return toast('Give the event a title', 'warn');
        if (!dateInput.value) return toast('Pick a date', 'warn');
        await put('events', {
          ...ev,
          title: title.value.trim(),
          date: dateInput.value,
          allDay: allDay.checked,
          startTime: allDay.checked ? null : start.value || null,
          endTime: allDay.checked ? null : end.value || null,
        });
        m.close();
        onchange?.();
      },
    }, isNew ? 'Add event' : 'Save'),
  ];

  const m = openModal(isNew ? 'New event' : 'Edit event', [
    title,
    el('label', { class: 'field-label' }, 'Date'),
    dateInput,
    el('label', { class: 'check-label' }, [allDay, 'All day']),
    timesRow,
  ], actions);
  title.focus();
}

function segToggle(mode, date) {
  const btn = (m, label) =>
    el('button', {
      class: 'btn seg-btn' + (mode === m ? ' active' : ''),
      onclick: () => navigate(`#/calendar/${m}/${date}`),
    }, label);
  return el('div', { class: 'seg' }, [btn('day', 'Day'), btn('week', 'Week')]);
}

function calNav(title, { onPrev, onNext, showToday, mode, date }) {
  return el('div', { class: 'cal-nav' }, [
    el('button', { class: 'btn', 'aria-label': 'Previous', onclick: onPrev }, '‹'),
    el('span', { class: 'cal-nav-title' }, title),
    showToday
      ? el('button', { class: 'cal-today-chip', onclick: () => navigate(`#/calendar/${mode}/${todayStr()}`) }, 'Today')
      : null,
    el('button', { class: 'btn', 'aria-label': 'Next', onclick: onNext }, '›'),
  ]);
}

export async function renderCalendar(root, { mode = 'day', date = todayStr() } = {}) {
  clear(root);
  root.append(el('div', { class: 'view-head' }, [el('h1', {}, 'Calendar')]), segToggle(mode, date));
  if (mode === 'week') return renderWeek(root, date);
  return renderDay(root, date);
}

async function renderDay(root, date) {
  // Modals mutate data, then redraw the whole view (head + seg included).
  const rerender = () => renderCalendar(root, { mode: 'day', date });
  const [tasks, events, focusMap, dailyNote, noteMap] = await Promise.all([
    getAll('tasks'),
    getAll('events'),
    focusMinutesByTask(),
    getDailyNote(date),
    notesByTaskMap(),
  ]);

  const dayTasks = tasks.filter((t) => t.dueDate === date);
  const dayEvents = events
    .filter((e) => e.date === date)
    .sort((a, b) => (a.allDay ? '' : a.startTime || '') < (b.allDay ? '' : b.startTime || '') ? -1 : 1);

  root.append(
    calNav(fmtDay(date), {
      mode: 'day',
      date,
      showToday: date !== todayStr(),
      onPrev: () => navigate(`#/calendar/day/${addDays(date, -1)}`),
      onNext: () => navigate(`#/calendar/day/${addDays(date, 1)}`),
    }),

    el('div', { class: 'panel-head' }, [
      el('h4', {}, 'Events'),
      el('button', { class: 'link', onclick: () => editEventModal(null, date, rerender) }, '+ Event'),
    ]),
    el('section', { class: 'panel' },
      dayEvents.length
        ? dayEvents.map((ev) =>
            el('div', { class: 'event-row', onclick: () => editEventModal(ev, date, rerender) }, [
              el('span', { class: 'event-time' }, eventTimeLabel(ev)),
              el('span', { class: 'event-title' }, ev.title),
            ])
          )
        : [el('p', { class: 'muted small' }, 'No events. Block time with “+ Event”.')]
    ),

    el('div', { class: 'panel-head' }, [
      el('h4', {}, 'Tasks due'),
      el('button', { class: 'link', onclick: () => editTaskModal({ dueDate: date }, rerender) }, '+ Task'),
    ]),
    el('section', { class: 'panel' },
      dayTasks.length
        ? dayTasks.map((t) => taskRow(t, { focusMin: focusMap[t.id], linkedNotes: noteMap[t.id], onchange: rerender, showDue: false }))
        : [el('p', { class: 'muted small' }, 'Nothing due this day.')]
    ),

    el('div', { class: 'panel-head' }, [
      el('h4', {}, 'Daily note'),
      !dailyNote &&
        el('button', { class: 'link', onclick: () => editNoteModal(null, rerender, { date }) }, '+ Note'),
    ]),
    dailyNote
      ? el('button', { class: 'card', onclick: () => editNoteModal(dailyNote, rerender) }, [
          el('div', { class: 'card-main' }, [
            el('h3', {}, dailyNote.title || 'Daily note'),
            dailyNote.body ? el('p', { class: 'note-body-preview' }, dailyNote.body) : null,
          ]),
        ])
      : el('section', { class: 'panel' }, [el('p', { class: 'muted small' }, 'No daily note for this day.')])
  );
}

async function renderWeek(root, date) {
  const [tasks, events] = await Promise.all([getAll('tasks'), getAll('events')]);

  // Week starts Monday.
  const d = parseDate(date);
  const monday = new Date(d);
  monday.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => {
    const day = new Date(monday);
    day.setDate(monday.getDate() + i);
    return dateStr(day);
  });

  const mondayStr = days[0];
  root.append(
    calNav(`Week of ${fmtDay(mondayStr)}`, {
      mode: 'week',
      date,
      showToday: !days.includes(todayStr()),
      onPrev: () => navigate(`#/calendar/week/${addDays(date, -7)}`),
      onNext: () => navigate(`#/calendar/week/${addDays(date, 7)}`),
    })
  );

  const today = todayStr();
  root.append(
    el('div', { class: 'week-list' }, days.map((day) => {
      const dayEvents = events
        .filter((e) => e.date === day)
        .sort((a, b) => ((a.startTime || '') < (b.startTime || '') ? -1 : 1));
      const dayTasks = tasks.filter((t) => t.dueDate === day && !t.done);
      const items = [
        ...dayEvents.map((e) => el('span', { class: 'week-item is-event' }, `${e.allDay || !e.startTime ? '' : fmtTime(e.startTime) + ' · '}${e.title}`)),
        ...dayTasks.map((t) => el('span', { class: 'week-item' }, `○ ${t.title}`)),
      ];
      const shown = items.slice(0, 3);
      const extra = items.length - shown.length;
      const dd = parseDate(day);
      return el('button', { class: 'week-row' + (day === today ? ' today' : ''), onclick: () => navigate(`#/calendar/day/${day}`) }, [
        el('span', { class: 'week-day' }, [
          el('span', { class: 'week-day-name' }, dd.toLocaleDateString(undefined, { weekday: 'short' })),
          el('span', { class: 'week-day-num' }, dd.getDate()),
        ]),
        el('span', { class: 'week-items' },
          items.length
            ? [...shown, extra > 0 ? el('span', { class: 'week-more' }, `+${extra} more`) : null]
            : [el('span', { class: 'week-item', style: 'color: var(--text-3)' }, '—')]
        ),
      ]);
    }))
  );
}
