# Ortiz OS — Suite Roadmap

The Ortiz OS family: personal apps sharing one architecture (static vanilla-JS
PWAs on GitHub Pages, local-first IndexedDB, optional private-Gist sync with
tombstones) and one visual language.

| App | Mark | Status | Users |
|---|---|---|---|
| [Learning OS](https://ortizzle.github.io/deep-learning-os/) | bulb | live | Chris |
| [Focus OS](https://ortizzle.github.io/ortiz-focus-os/) | stopwatch | live | Chris |
| Home OS | house (TBD) | kickoff written | Chris + wife |

## The integration thesis

All apps deploy to `ortizzle.github.io/<app>/` — **one origin**. IndexedDB and
localStorage are origin-scoped, so the apps can read each other's local data
directly: no server, no API, no network. Integration is a storage-contract and
design problem, and the contract already holds everywhere: records carry
`id`/`createdAt`/`updatedAt`, deletions tombstone, snapshots are versioned,
storage is namespaced per app (`dlos.*` / `ofos.*` / `ohos.*`).

## Phases

**Phase 0 — build Home OS standalone** (next). Same pattern as Focus OS: port
`store.js`/`ui.js`, own namespace, own repo. New ground: two-user shared Gist,
recurrence engine, deterministic nudge rules. See `ortiz-home-os-kickoff.md`
in its project folder.

**Phase 1 — deep links.** Cheap, high "family" feel. A Home OS chore opens a
Focus OS timer (`/ortiz-focus-os/#/timer`); a Focus task can reference a
Learning topic. Cross-app URLs only; zero shared data.

**Phase 2 — the hub.** One "today" surface that same-origin-reads all three
databases: due tasks + focus minutes (Focus), reading/lessons (Learning),
maintenance + groceries + appointments (Home). Either a fourth micro-app or a
view inside Home OS. Read-only against sibling stores; each app remains the
sole writer of its own data.

**Phase 3 — shared core (only when duplication hurts).** Factor `store.js`,
`ui.js`, and the design tokens into one shared module; optionally a single
shared sync Gist ("the bus") for genuinely cross-cutting records. Cost:
the apps start versioning together. Don't pay it until Phase 2 friction
proves it's worth it.

## Per-app next steps

- **Home OS:** scaffold v1 → v1.5 Google Calendar read-only overlay (GIS
  browser OAuth, `calendar.readonly`, token on-device) → v2 Claude advisor
  (in-app key like Learning OS, or a scheduled routine + email digest).
- **Focus OS:** adopt the same Google Calendar overlay module once Home OS
  proves it.
- **Learning OS:** steady state; picks up the shared core in Phase 3 if that
  lands.

## Standing constraints

- Local-first, no servers, no accounts — the device is the identity.
- Google Keep has no consumer API; grocery voice-capture stays a Keep
  paste-import until that changes.
- True web push needs a server; nudges are on-open + best-effort periodic
  background sync until a relay is ever justified.
- De-gamified everywhere. No XP, no levels; Home OS drops streaks too.
