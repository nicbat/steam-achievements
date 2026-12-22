# Current handoff

Updated 2026-12-21. Start with [repository rules](../../AGENTS.md) and
[the contribution workflow](../../CONTRIBUTING.md). This file replaces the prior
append-only handoff; historical migration evidence is linked from the [docs index](../README.md).

## Branch and review state

Work is committed on `ui/consistency-audit` in [draft PR #1](https://github.com/nicbat/steam-achievements/pull/1).
The inherited React-to-SvelteKit migration is checkpoint `253793e`; main still contains
the prior app at this handoff. The PR includes that baseline as well as repairs, so its
scope is larger than a UI bugfix. Do not interpret preservation of the baseline as approval.
Check Git before relying on these branch facts in a later session.

Follow-up branches (all pushed; no PRs opened yet):
- `chore/format-compressed-source` (from `ui/consistency-audit`): Prettier formatting of
  the compressed source and a `.prettierrc`; no behavior change.
- `ui/shadcn-adoption` (from the formatting branch): shadcn Sidebar, Tooltip, Sonner and
  Select adoption, plus parity fixes against the React app on `main` — live-import
  unavailable notice, no check-date labels for the sample, restored How it works, welcome
  page, Overview counts/rounding note/sample banner/footer credit, per-unlock impact in the
  game panel, and Optimizer/rarest-unlocks rebuilt from Card parts and Table.
- `feat/companion-pages` (from `ui/shadcn-adoption`): Last two weeks, Activity and
  Backlog pages, computed in `src/lib/companion.ts` from data the import already collects,
  measured from the library's collection time. Session tracking, playtime snapshots, news
  and friends were considered and dropped by the owner.
- `ui/steam-theme` (from `feat/companion-pages`): Steam-inspired palette, default border colour
  and shadcn dark variants.
- `ui/feedback-pass` (from `ui/steam-theme`): compact phone rows, single-action welcome page,
  Get started before a library exists, clearer Backlog and Activity labels.
- `ui/component-shapes` (from `ui/feedback-pass`): grouped compact sidebar and a redesigned
  import flow (steps, notices for problems, a wall of game art that lights up as games are
  checked, live totals and rarest find, results at the end). `node
  scripts/simulate-import.mjs` replays a full import with Steam faked; add `--watch` to drive
  it.
- `ui/quiet-surfaces` (from `ui/component-shapes`): the owner's chosen shape direction on
  every page: thin borders, small corners, number strips, compact controls and rows. Sizes
  and radii come from tokens in `src/app.css`; see the style guide.
- `perf/interaction-speed` (from `ui/quiet-surfaces`): library data is `$state.raw`, so it must
  be replaced, never edited in place. Optimizer sliders save once they settle, impact is
  computed per row in constant time, and Achievements search reuses the sorted list. Overlays
  dim the page instead of blurring it, which made scrolling the game pop-up lag.

Vercel creates PR previews automatically. Production rollout has not been verified in
this audit. Do not equate a preview, build or test pass with public-import readiness.

## Completed and verified

The [UI repair record](ui-repair-plan.md) documents navigation selection, shared styling,
mobile records/navigation, retained filters, plan presentations, stable artwork and import
scrolling. Follow-ups repair Full recheck/Quick refresh, collector file selection and
clipboard feedback, game-detail filter reset/recovery, and Refresh library after completion.
Local development also offers Reset local refresh cooldown for the saved profile when
there is no unfinished checkpoint. This resets only the app timer, sends no requests,
and is absent from production builds.

Application commit `8fc5a6b` passed [Verify application run 43647145302](https://github.com/nicbat/steam-achievements/actions/runs/43647145302):
Svelte check, 98 JavaScript tests, 12 Python tests, all mocked browser flows and production
build. Local checks also passed. No real Steam calls were used by these tests. Visual
artifacts referenced in the repair record live under `/tmp` and may no longer exist.

Repository workflow now has canonical rules, a contribution guide, a documentation index,
a PR template and application CI. These describe the process; they do not enforce branch
protection or prove all interactions correct.

Evidence for `ui/shadcn-adoption` (local only, 2026-12-19): `npm run check` clean,
101 unit tests, every mocked browser flow (each slice adds one) against a local dev
server, and `npm run build`. Screens were inspected at 1440px and 390px. No CI run or
preview deployment exists for it yet.

## Next work and limits

0. Open PRs for the follow-up branches above, in order, when the owner agrees.

1. Keep this PR draft while reviewing the inherited migration and repaired interface.
2. Continue focused acceptance checks for optimizer thresholds, plan import/export variants,
   and backup/restore entry points. Record exact starting states and outcomes; fix confirmed
   issues in separate commits. Do not begin another broad redesign.
3. Actual-user comprehension, accessibility conformance and live-network performance remain
   unproven. Local interaction speed has been measured; see the backlog below.
4. Before public live imports, verify deployment protections and a monitored pilot using
   [deployment checks](free-tier-readiness.md) and [monitoring](vercel-monitoring.md).
   Browser accounting is not a global quota across server instances or hostile clients.

## Interaction speed backlog

Proposed 2026-12-21 and not started. Items 1, 3 and 4 are the suggested first slice.

Timings are single runs on the local dev server in headless Chromium with 4x CPU slowdown,
using the sample library (203 games, 8,967 achievements, 5 MB). "Saved" means that file was
loaded as the saved library. Use them to compare changes, not as real-world figures.

Worth doing:

1. **Show plan changes at once.** On a saved library "Add to plan" takes about 930 ms to
   change and "Plan 100%" about 1,090 ms, because `change()` in `src/routes/+page.svelte`
   waits for the save. Show the change first, save in the background, and keep the existing
   unsaved-changes recovery if the save fails.
2. **Save only what changed.** `DatasetSession.update` clones, validates and writes the whole
   library for every plan or preference edit. Storing plans and preferences separately avoids
   that, but needs an IndexedDB migration and must keep revision checks, backups and recovery.
   Do it as its own task, after item 8 shows whether it is still needed.
3. **Start at the top after changing page.** "Next" leaves the reader at the bottom of the new
   page on Achievements and in the game pop-up. Library pages the same way but was not checked.
4. **Show fewer Achievements rows.** Filtering, sorting or paging freezes for 440-510 ms with
   50 rows. Row rendering is the likely cause, not confirmed; try 25.

Smaller:

5. **Share one tooltip per list.** Each Achievements row creates one or two. Gain not measured.
6. **Keep the sorted Achievements list between visits.** It is sorted again on every open.
7. **Preload Trends and Activity** when their sidebar item is hovered or focused. Both load on
   first open. Gain not measured.

Check before release:

8. Time a production build; every figure above is from the dev server.
9. Time a large import, including the wall of game art with hundreds of games.

Already smooth (median 17 ms per frame): scrolling Overview, Library, Achievements, Activity,
Backlog, Optimizer, Trends and the game pop-up, and dragging the Optimizer sliders.

## Contracts to preserve

- SvelteKit, shadcn-svelte and the existing theme; browser-owned IndexedDB data with backup
  export/restore. No new cloud database, paid service or background-job requirement.
- Server-only Steam key. The browser keeps a queue of up to five games under way, one game
  (up to three operations) per request; schema precedes dependent requests. Reservations are
  saved before dispatch, and games that finish together share one save.
- Explicit profile review and resume; bounded allowance and persisted reservations.
  No automatic retry or import on reload. In-flight results settle and
  are kept before a pause, denial or rate limit stops the queue.
- Confirmed absent schema is a normal seven-day cache; unavailable progress uses a separate
  one-day cache. Uploaded empty arrays alone do not prove absent schema.
- Paused/active checkpoints and unsaved-data recovery survive UI repairs. Tests use isolated
  browser storage and mocked Steam endpoints; never reset the user's normal browser data.

Use CONTRIBUTING.md for the code map and commands. One dev server per checkout; stop it
before build. Do not carry stale process IDs, test totals or deployment assumptions forward
without checking. Update this handoff in place when the work or evidence changes.
