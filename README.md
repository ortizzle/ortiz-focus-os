# Ortiz Focus OS

Personal productivity PWA — to-do list + calendar + notes + focus timer, all
connected in one place. Sister project to
[Ortiz Learning OS](https://ortizzle.github.io/deep-learning-os/), sharing its
architecture and visual language.

**Stack:** vanilla HTML/CSS/JS, ES modules, no build step. Local-first
(IndexedDB) with optional private-Gist sync. Deployed as a static site to
GitHub Pages at `ortizzle.github.io/ortiz-focus-os/`.

## Run locally

```
node .claude/serve.js   # serves on http://localhost:8124
```

(Any static file server works; a server is needed because ES modules don't
load over `file://`.)

To preview the whole suite on one origin — required for the Home OS hub's
cross-app IndexedDB reads — run `node .claude/serve-suite.js` (port 8123): it
mounts all three sibling checkouts at their GitHub Pages paths.

## The connected thread

- A task's due date surfaces it on the **calendar**.
- A **focus session** can target a task; completed sessions accumulate
  minutes against it.
- A **note** can attach to a day (daily note) or link to a task.
- **Home** surfaces today's due tasks, daily note, and focus minutes together.

## Data

All records live in IndexedDB (`tasks`, `events`, `notes`, `focusSessions`,
`profile`, `tombstones`) and carry `id`/`createdAt`/`updatedAt`. Sync is
pull-merge-push against a single private Gist, newest-`updatedAt` wins,
with tombstones so deletions never resurrect. Export a JSON backup from
Settings.
