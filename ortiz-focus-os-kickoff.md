## Project

Build **Ortiz Focus OS**, a personal productivity PWA for Chris (Director of Customer Success at Lofty) — a sister project to **Ortiz Learning OS** (`ortizzle.github.io/deep-learning-os/`), reusing the same architecture but a fully separate app, repo, and identity. Static multi-file web app deployed to GitHub Pages at `ortizzle.github.io/ortiz-focus-os/`. No server, no build step, no frameworks — vanilla HTML/CSS/JS with ES modules via `<script type="module">`.

Inspired by a "dream productivity app" ad: to-do list + calendar + notes + focus timer, all connected in one place.

## v1 Scope (build these)

1. **To-do list** — Tasks with title, optional due date, optional priority, done/not-done. Simple flat list is fine for v1 (no nested projects yet). A task can optionally link to a note and/or accumulate logged focus time.
2. **Calendar** — Day and week views. Shows tasks by due date and any manually created time-blocked events. Month view is not required for v1.
3. **Notes** — Freeform quick notes (title + body). A note can optionally be a "daily note" (attached to a specific date, shown on that calendar day) or linked to a specific task.
4. **Focus timer** — Pomodoro-style session timer (default 25 min, adjustable). Can optionally be started "against" a task, logging session duration to that task's accumulated focus time. Track total focused minutes per day (mirrors the reading-minutes tracker in Ortiz Learning OS).
5. **The "connected" thread** — this is the point of the app, not a nice-to-have:
   - A task's due date surfaces it on the calendar.
   - A focus session can target a task; completed sessions accumulate against it.
   - A note can attach to a day (daily note) or to a task.
   - Home/day view surfaces all three together: today's due tasks, today's daily note, today's logged focus minutes.
6. **Home dashboard** — Today's tasks, a quick-capture box (task or note), current streak (day used the app) and today's total focus minutes. **De-gamified from the start**: streak + simple counts only — no XP, levels, or achievements (this is a hard preference carried over from Ortiz Learning OS; don't reintroduce game mechanics).

## Out of scope for v1 (do not build)

Nested projects/sub-tasks, recurring tasks, calendar sync with external services (Google Calendar etc.), note backlinking or a knowledge graph, collaboration/multi-user, natural-language due-date parsing, AI features of any kind (this app doesn't need Claude — it's pure local productivity tooling; revisit only if a specific AI-assisted feature is explicitly requested later, e.g. "suggest today's focus block"). Leave clean extension points but do not build ahead of need.

## Architecture

```
ortiz-focus-os/
├── index.html          # shell + view containers
├── styles.css           # single stylesheet, CSS custom properties for theming
├── app.js               # router, view switching, init
├── modules/
│   ├── store.js         # data layer: IndexedDB local-first + Gist sync (port directly from Ortiz Learning OS, tombstones included)
│   ├── tasks.js          # to-do CRUD + rendering
│   ├── calendar.js        # day/week view rendering
│   ├── notes.js           # notes CRUD + rendering
│   ├── timer.js            # focus timer, session logging
│   ├── dashboard.js        # Home: today's tasks, quick capture, streak, today's focus minutes
│   └── ui.js               # shared el()/toast/modal/share helpers — port directly from Ortiz Learning OS
├── manifest.json
└── sw.js                # service worker — use the network-first-with-revalidate strategy from Ortiz Learning OS (cache-first caused a real stuck-update bug there; don't repeat it)
```

## Data layer (store.js) — important

**Port `modules/store.js` from Ortiz Learning OS wholesale** — it already solved the hard problems for this exact pattern:
- Local-first: all reads/writes go to IndexedDB.
- Gist sync: single private GitHub Gist, pull-merge-push, newest-`updatedAt`-wins per record.
- **Tombstones are required, not optional** — Ortiz Learning OS shipped without them at first and deleted highlights silently came back on next sync; the fix is already written and tested. Copy the `tombstones` store + `remove()`/`mergeSnapshot()` tombstone logic as-is.
- Version the snapshot: `{ schemaVersion: 1, data: {...} }`.

Schema (all records carry `id`, `createdAt`, `updatedAt`):
- `tasks`: { title, dueDate?, priority?, done, doneAt?, linkedNoteId? }
- `events`: { title, date, startTime?, endTime?, allDay, linkedTaskId? } — for manual time-blocks not tied to a task
- `notes`: { title, body, date?, linkedTaskId? }
- `focusSessions`: { taskId?, startedAt, durationMin, completed }
- `tombstones`: { store, recordId, deletedAt } — port directly
- `profile`: { streak, lastActiveDate, totalFocusMinutes } — no XP/level/achievements fields at all

## Design

Same visual language as Ortiz Learning OS for consistency across "the Ortiz OS family," but with **its own icon/mark** — do not reuse the light bulb. Suggest something in the same crafted-line-icon style (thin rounded strokes, no fill) themed around focus/time — e.g. a simple checkmark-in-circle, a compass, or a clock/timer glyph. Confirm with Chris before finalizing.

- Cool neutral palette, accent-color picker (blue/teal/indigo/plum/amber), light + dark themes via CSS custom properties — port the token system directly.
- Mobile-first (Chris is on Android/Chrome — use "Add to Home screen," not iOS language).
- Modern, calm, premium: Notion/Linear/Raycast inspiration, generous whitespace, Inter or system font stack.
- Crafted inline-SVG icons only — never emoji or obscure Unicode glyphs (they render inconsistently on Android; this bit Ortiz Learning OS once already).

## Workflow rules

(Same as Ortiz Learning OS, carried over as Chris's standing preferences)
- Small commits, clear messages; he pushes/deploys via `gh` or reviews deploys himself.
- Show a brief view-layout plan before large UI work.
- Never destructive: surgical edits, not whole-file rewrites, for small changes.
- After the initial scaffold, give a local test checklist before deploy.
- Verify UI changes in an actual browser preview before declaring done, not just by reading code.

## First deliverable

Scaffold the full file structure with a working shell: navigation between Home / Tasks / Calendar / Notes / Timer / Settings, IndexedDB store initialized with the schema above (tombstones included from day one), settings view for Gist config, and one end-to-end happy path: create a task with a due date → see it on the calendar → start a focus session against it → see logged minutes on Home. Then stop and let Chris test before deploying.
