# Fuel — working notes

## Before you edit

This app is worked on from two places: the local clone in `~/Downloads/projects/fuel`, and
Claude Code cloud sessions, which clone fresh and push straight to GitHub. Whichever copy is
in front of you may not be the newest.

Run `git fetch origin && git status -sb` before changing any file, and say plainly where
things stand — behind, ahead, or carrying uncommitted work. If the clone is behind, pull
first rather than after. A merge git resolves cleanly can still be wrong: git only stops on
changes that *overlap*, so two sessions editing the same function from different sides merge
quietly into something broken.

## What this is

Single-file PWA. `index.html` holds all CSS and JS. No build step, no framework.
Follows the ortizzle family-app standards: createElement only, never `innerHTML` with
data, no `alert`/`confirm`/`prompt`, 44px tap targets, Arizona dates.

## The Harbor palette

Deep blue and brown. Light is warm cream with navy ink and a leather accent; dark is
navy with bone ink and a brass accent. Colour is reserved for data and state — the
interface itself is navy, cream and brown only.

| Role | Name | Light | Dark |
|---|---|---|---|
| Page ground | Sailcloth / Deepwater | `#f3eee5` | `#0e1626` |
| Card surface | Chalk / Hull | `#fffcf7` | `#172236` |
| Raised surface | Drift / Berth | `#f2ece1` | `#1e2b44` |
| Sunken surface | Dune / Keel | `#e7dfd0` | `#283753` |
| Primary ink | Harbor Navy / Bone | `#172a45` | `#f1e9dc` |
| Secondary ink | Slate / Driftwood | `#3f4e6e` | `#c3bbac` |
| Muted ink | Fog / Ash | `#6f7a8c` | `#8b91a0` |
| Accent | Leather / Brass | `#8a5a2b` | `#d2a06f` |
| Protein | Rust / Coral | `#b8302f` | `#d9455e` |
| Carbs | Ochre / Amber | `#a37a00` | `#bd8b1f` |
| Fat | Cobalt / Periwinkle | `#4257d9` | `#7488ff` |
| Fibre | Pine / Sea Green | `#2f8a4e` | `#3aae6c` |
| Danger | — | `#c0392b` | `#ff6b5f` |
| Good | — | `#2e8b57` | `#4cc98a` |
| Warning | — | `#b7791f` | `#f0b73a` |

Type is Manrope throughout. Radius 12px, 18px for cards.

The four macro colours were validated with the dataviz palette checker against both
surfaces: colour-blind separation, a normal-vision distinctness floor, and 3:1 contrast.
**Do not eyeball replacements** — re-run the validator if you change one. The P / C / F
letters always sit beside the numbers so identity never depends on colour alone.

## Things that will bite you

- **The manifest and icons must be real files at real URLs.** Generating them at runtime
  as a `blob:` URL or `data:` URI makes Chrome fall back to a badged bookmark shortcut
  instead of installing the app.
- **All `ortizzle.github.io` apps share one localStorage origin**, so two apps on that host share
  storage on a given device. That is how the workout hook reads its Gist keys without any
  plumbing. The source is **The Howler Pack**
  (`pack_gist_id` / `pack_gist_token` / `pack_me`, JSON-encoded by the Pack's `Store`, file
  `howler-pack.json`, `workout` records with `member`/`act`/`min`/`detail`); the original Howlers
  (raw `howlers_*` keys) only fills days the Pack has nothing for, until it sunsets after Jan 17,
  2027. Pack items carry their own Fuel `kind` (`howlerKind(type, h)` honours it); the Tread is a
  run only at ≥4.5 mph, otherwise a walk (the conservative burn). Cache ids, `source:'howlers'` and
  the `wk_howl_` prefix are unchanged so existing promoted/imported records still match.
- **The Pack also keeps its data in IndexedDB** (Dec 17, 2026: the shared localStorage filled up on Sedona's phone). `Howlers.loadIDB()` (run at the start of every `syncPack`) reads the Pack's `pack_db` database (store `kv`: `data`, `gist_id`, `gist_token`, `me`, `goal_lb`) read-only, and only if it already exists, so Fuel never creates it. `packLocal()` merges it with `pack_data` (newest `updatedAt` wins); `packConfig()` and `packGoalLb()` fall back to its keys. Test: `tools/test_packidb.js` (`python3 -m http.server 4400`).
- **Fuel's log is in IndexedDB too** (Chris, Dec 22, 2026: the shared ~5 MB localStorage fills up). `KV` is `fuel_db`, store `kv`. `Store.set('data')` writes both copies; any other key goes to IndexedDB only when localStorage refuses it, and the old localStorage copy is then removed, so **a non-data key in `KV.mem` is always the newer one**. The app draws from localStorage at once; `adoptStored()` folds IndexedDB in when it answers, however late (`mergeStored`, newest `updatedAt` per record). Never purge tombstones in that merge, or while `KV.lsFull`: localStorage then holds an older copy that would bring deletions back. "Clear all data" stamps `data.epoch`; the copy with the later epoch wins whole. The Pack reads `fuel_db` for its Fuel card (`fuelKey` there), so keep the shape. Test: `tools/test_storage.js`.
- **One weight: the Pack's latest weigh-in** (Chris, Dec 22, 2026). `currentWeightLb()` is `packWeighin()` (`pack_weighins`), else the typed `profile.weightLb`; both weight boxes are read-only when there's a weigh-in, like the goal. **It stays on this phone**: never copied into `settings` (they go into backups and Drive), never in `profileContext()` or any prompt. `renderWeightNudge()` (today only) offers "You're down 19 lb…" only once the weight has moved the daily target by `NUDGE_KCAL` (100 kcal, about 15–20 lb; Chris, Dec 22, 2026: 5 or 10 lb makes no real difference) since `target_weight` (set by Apply; before that, the typed weight), and again only after another 100 since Not now (`target_weight_skip`). While losing it never speaks up for a gain, and it never suggests a target below the floor. It only opens the targets sheet; nothing changes until Apply.
- **Every storage read and write goes through `Store`**, which namespaces with `fuel_`.
  That single choke point is what would make per-person profiles cheap.
- **Dates go through `AZ`.** Never `toISOString().split('T')[0]` — it drifts to UTC.
- **EXIF is read before the resize, never after.** `shrinkImage` redraws through a canvas,
  which drops all metadata, so `photoTimestamp` must see the original `File`. EXIF
  `DateTimeOriginal` is wall-clock at capture with no timezone, so use it as-is rather than
  passing it through `AZ`.
- **Scans default to Packaged** and deliberately do not write `last_context`, so scanning a
  bar never changes what your next hand-added meal defaults to.
- **`serving.label` is free text; `serving.grams` is the number that matters.** Editing the
  gram weight rescales `per` proportionally and rescales `servings` inversely, so correcting
  a wrong serving size never changes the day's total. Open Food Facts entries with no serving
  size on file come back flagged `serving.unknown` with per-100g figures.
- **Never hand a conditional child to a native `append()`** — it renders the literal text
  "null". Use `addKids(parent, ...)` or the `el()` helper, both of which filter.
- **`updateEntry` mutates the record in place.** Capture any before/after comparison *before*
  calling it, or you will compare a value against itself.
- **`.brand` is the app wordmark** (22px, weight 800, scoped to `header.top`). A log entry's
  brand uses `.ebrand` — the two shared a class name and every brand in the log rendered at
  wordmark size. Check for collisions before reusing a short class name.
- **Never write into a field that has focus.** Servings and "grams eaten" drive each other, and
  normalising the box mid-keystroke swallows a half-typed decimal: "20." becomes "20", so the
  next key lands as "205" and 20.5 g logs as 205.1 g. Linked fields update each other, never
  themselves — use `setNum`, which no-ops on `document.activeElement`, and tidy the typed box
  on `blur` only when it no longer matches the portion.
- **The stepper keeps three decimals, `fmtServ` shows two.** A portion typed in grams rarely
  lands on a round fraction of a serving (20.5 g of a 15 g serving is 1.367), and rounding the
  stored value to 1.37 would read back as 20.6 g. Grams are the honest number; the servings
  count is a label.
- **The stepper's number is a real input now, not a span — tap it to type a value.** `bump(dir)`
  tracks one boolean, `pressed`: the first press since landing on a value (typed, or a fresh
  stepper) is a whole-number `step` (default 1); every press after that is a quarter-step
  `fineStep` (default 0.25) — in *either* direction. An earlier version made the fine step
  conditional on reversing, which sounds reasonable but is not what it feels like to use: press
  the same button twice and the second press silently jumps by a whole number again, which
  reads as broken once you notice it. One rule, no direction-dependent special case, is the
  right design here — don't reintroduce the reversal-only version. The one exception is the
  edges: a whole step that would run past `min` or `max` takes the quarter step instead (Chris,
  Dec 3, 2026: a scanned belVita at 1 serving went straight to 0.05 on the first −, because
  1 − 1 = 0 clamped to the product card's 0.05 floor). So 1 → 0.75 → 0.5; 3 → 2 as before. Typing a value directly, or
  even clearing the box to empty (still routes through `change`), resets `pressed` to false, so
  the next button press starts fresh at a whole step. `focus` selects all the text so typing
  overwrites rather than appends; commit is on `change` (fires on blur), matching `kcalIn` in
  the targets sheet, not `input`+`blur` like the grams fields — there is nothing here that needs
  to update live as you type. The global `input,select,textarea` rule (padding,
  `min-height:44px`, `width:100%`, a border) is reset back down for `.stepper .sv` specifically,
  the same trap `.checks input[type=checkbox]` hit earlier. Every `stepper()` call in the app is
  a servings/portion field, so this is one shared component, not a per-screen choice — do not
  give one call site a different `step` without a reason; the four that existed before this were
  an accidental inconsistency, not a design.
- **A meal's subtotal is a heading, not a footnote** (Chris, Dec 10, 2026: the breakfast subtotal was "a smaller font and unbolded compared to the entries"; prototype C of three, chosen over a bold header bar and a meal card with a total footer). `.meal-head` holds the meal name and its kcal at 19px / 800 (bigger than an entry's 17px), a brass `.mh-share` bar for its share of the plain calorie target (`state.settings.targets.kcal`, not the earned room), "N% of the day's target", and the meal's P / C / F through `macroText(dayTotals(group), 1)`. No target on file: no bar or %.
- **Fiber shows as `Fb` on log rows and meal headers, only above zero** (Chris, Dec 15, 2026). `macroText(per, mult, 'short')`; `true` still spells out "Fiber" on the product card. A database entry with no fiber on file stores 0, so a zero is hidden rather than shown as a fact.
- **Recents are derived, never stored** — `recentFoods()` folds the log by barcode, or by name
  plus brand when there is none. Saved meals are a second record type, `savedmeal`, so they
  inherit backup, restore-merge and tombstones. Everything that reads the log filters on
  `type === 'entry'`, so new record types are additive.
- **The Recent tab has two independent tap targets per row, not one.** A checkbox selects into a
  batch; tapping the row's own text (the `.qinfo` button) still opens the single-item adjust card
  unchanged, exactly like a saved-meal row's button-plus-icon-button split. `selected` is a
  `Map<key, food>` declared once outside `draw()`, so it survives every redraw from typing in
  search — a checked row that scrolls out of a filter still counts toward the batch — and the
  commit uses each item's own last-used `servings`/`serving`/`per`/`context` untouched, under one
  shared Meal picker (`batchMeal`, default `guessMeal()`) for the whole batch. Recent items carry
  no stored `meal` of their own, hence the shared picker; they do carry their own `context`, hence
  no shared one for that. Checkboxes default unchecked — this is not the photo/description
  estimate flow's opt-out-what's-wrong pattern, it is opt-in on a list that can hold 40 rows.
- **Sheets sit above the keyboard** (Chris, Dec 14, 2026: searching Recent down to one food left it under the keyboard, so he had to close the keyboard to tap it). Chrome on Android lays the keyboard *over* the page, and a `.sheet` pinned to the bottom and sized to its content shrinks behind it. `fitSheetToKeyboard(overlay, sheet)` (from `openSheet`, undone in `closeSheet`) fits the overlay to `visualViewport` while a keyboard covers 60+ px, and on the first focus of a text box locks the sheet's `min-height` at its current height, so a filtered list stays under the search box. The lock is not released on blur: tapping a row blurs the box, and shrinking then would make the tap miss. `interactive-widget=resizes-content` in the viewport meta was considered and rejected: it would lift the fixed `.capture-bar` over the keyboard elsewhere.
- **Recent foods are reordered by daypart, never re-fetched or re-limited for it.**
  `recentFoods()` folds a per-food meal histogram (`meals: {mealKey: {count, lastAt}}`) into
  `topMeal` — the meal a food is logged under *most often*, ties broken by whichever happened more
  recently — and still returns its usual 40-by-recency. The Recent tab's `draw()` does the actual
  boost: a stable `.sort()` keyed on `topMeal === guessMeal()` pulls today's daypart to the
  front as a group, because `Array.prototype.sort` is spec-stable. **Inside each group, repeats
  come first** (Chris, Dec 11, 2026: "anything that is more than once, and like a snack, get
  preference considering the frequency"): foods with `freq` ≥ 2 (times logged in the last
  `RECENT_FREQ_DAYS`, 30) by `freq`, most first, ties by recency; one-offs follow by recency. The row
  says "N× this month". **The list is at least the last 7 days** (`RECENT_WEEK`): every food eaten
  in that week, and every repeat in the 30 days, is always included even past 40; other foods
  only fill up to the limit. `recentFoods(1)` stays a cheap "anything at all?" check. Do this reorder in `draw()`, not inside `recentFoods()` itself — other callers
  (`openAddSheet`'s existence check) want plain recency, not a time-of-day opinion.
- **Plain foods use reference numbers; only the weight is a guess** (Chris, Dec 4, 2026: two chicken breast estimates came back at 25 and 36 g protein per 100 g, against about 31). `parseEstimate` runs every item through `applyPlainRef`: if `plainFoodRef(name)` matches `PLAIN_FOODS` (per-100 g USDA SR Legacy values, cooked) and the item has `grams`, its numbers are recomputed from the weight, `ref` names the food, and the card shows "✓ USDA values for chicken breast · only the weight is estimated". `PLAIN_PREP` skips anything prepared (fried, breaded, sauced, in a dish) and raw meat, and items with `from_label` (read off a Nutrition Facts label) are left alone. Watch the regex for substrings: `pie` matched "piece" and `tender` matched "tenderloin" until they got word boundaries. Test: `fuel-plainref-test.js`.
- **Editing an entry re-remembers the product** behind its barcode, otherwise the next scan
  hands back the numbers you just corrected.
- **Restore merges, never overwrites.** Newest `updatedAt` wins and tombstones are
  respected, so an old backup cannot delete newer entries or resurrect deleted ones.
- **Claude summaries are records, not DOM.** `render()` rebuilds the whole log view on every
  date change and every edit, so anything that lives only in a local div is gone the moment
  you step to another day. Day summaries save as `sum_day_<date>` and range analyses as
  `sum_range_<week|last|w4>_<first day>` — deterministic ids, so re-running overwrites instead of piling up, and an old
  week's analysis can never show for a new week (Chris, Dec 7, 2026: "the last 7 days reflects 7 days from a long, long time ago"
  — the old `sum_range_7` kept showing a weeks-old analysis). **Insights run on Monday–Sunday weeks like The Howler Pack**
  (`INSIGHT_RANGES`, `insightsWindow`): This week (Monday to today), Last week, 4 weeks (from the Monday three weeks back), with
  the dates shown under the switch.
  Each carries a `fingerprint` of what was actually summarized (entry count, rounded kcal,
  newest `updatedAt`, workout count); when it no longer matches, the card is marked stale
  rather than hidden. Summaries untouched for `SUMMARY_KEEP_DAYS` are pruned on the next save
  — by when they were *written*, not the day they cover, so summarizing an old day still keeps it.
- **Workouts are records too** (`type:'workout'`), so they ride along in backups, restore-merge and
  tombstones without any extra code. `dayMovement(date)` is the one place that decides what a day's
  movement is: native records if there are any, else The Howlers' read-only cache — never both, so
  importing Howlers history cannot double-count. Everything that reads the log still filters on
  `type === 'entry'`, so entries and workouts never leak into each other's totals. Both branches
  share `sumWorkouts(items)` for the minutes/kcal/estimated rollup — Howlers items are mapped to
  `{kind, minutes, ...}` first (no `kcal` of their own), so `workoutKcal()` runs identically for
  both sources and a Howlers day gets the same weight-based MET estimate a native workout of that
  kind and length would. No weight on file still means no invented number, same as native.
- **Pack workouts come from the phone first, no Settings trip** (Chris, Dec 7, 2026: "more easily pull howler data, without going to settings"). `Howlers.packLocal()` reads the Pack's own copy on this phone (`pack_data`, shared origin), which holds whatever was just logged there, synced or not. `refreshLocal()` rebuilds the cache from it (no network) on open and every time Fuel comes back to the front (`visibilitychange` → `syncPack`); the Gist is read when the cache is 10+ minutes old, or on the Move card's **↻** (`packRefreshBtn`, also on a Rest day), and merged with the local copy newest-`updatedAt`-wins (`buildPack`). Days from the original Howlers carry over through a local rebuild. The Move card says "From The Howler Pack · checked 3 min ago".
- **Pack workouts bring their own calories** (Chris, Dec 3, 2026: two Peloton Tread walks Peloton put at 489 and 334 kcal showed ~207 each, and the ring said +104 while the Move card said +219). `readPack` copies `detail.kcal` into each item (`kcal`), `dayMovement` passes it on, and `workoutKcal` uses it as-is (no ~); only items with none fall back to the MET estimate. The cache carries `v: 2`, so an older Pack cache without calories is re-read on the next open. Promoting an item (`openMoveSheet` prefill, its sibling items, `importFromHowlers`) keeps the number. After the boot-time Pack refresh, `renderSummary()` runs too, so the ring's earned room always matches the Move card. Test: `fuel-packkcal-test.js`.
- **A Howlers item becomes editable by becoming native, not by Howlers becoming writable.**
  `dayMovement()`'s Howlers items now carry `id: 'wk_howl_' + date + '_' + h.type + '_' + i` —
  the exact id `importFromHowlers()` would give the same entry — plus `date` and
  `source:'howlers'`, so `workoutCard(w)` can tell a live-but-unsaved item from a real record
  with one check, `!!state.data.records[w.id]`, no new field needed. Tapping an unsaved one calls
  `openMoveSheet(w.id, w)` — the second argument is `prefill`, used only when `id` doesn't resolve
  to a record — which seeds the form but writes nothing until Save. On Save, every *other* Howlers
  item for that date is silently promoted alongside the edited one, at their own matching ids,
  before the one `saveData()` — native beats Howlers for the whole day once any record exists, so
  promoting only the tapped item would make its untouched siblings vanish from the day instead of
  just going quiet. `howlerKind()` itself was deliberately left alone (`walk_run` still maps to
  `'run'`, MET 9, even though a given entry might really be a walk) — the fix is giving the human
  a box to type the real number in, not guessing harder at one.
- **`mirrorChart()` is a second, separate chart function, not a mode bolted onto
  `columnChart()`.** Only the Calories-per-day card uses it, and only on a range with `S.anyOut`
  — `S.days` carries plain numbers either way, the branch in `renderInsights` just decides which
  renderer reads them. It draws intake climbing up from a *shared* zero line and burn falling
  away below it on the *same* px-per-kcal scale — one `niceStep()` ceiling for intake (`topIn`),
  a second, independent one for burn (`botOut`), but the ratio `plotH / (topIn + botOut)` is the
  single conversion both halves use. Do not give burn its own independently-fit scale to make
  small bars look bigger — that would be the same mistake the netted ring was rejected for, just
  moved into a chart. The down-bar path is the up-bar path with every vertical delta and arc
  sweep-flag mirrored (`v-(h-r)`→`v(h-r)`, sweep `1`→`0`) — a deliberate, checked transform, not
  a freehand guess; verify any change to it by reading `getBBox()` heights back in a test, the
  way `mirror-chart-check.js` does, since a wrong sweep flag still *looks* like a rounded rect at
  a glance and only shows wrong on the corner you flipped. Lower-half gridlines are labeled with
  the plain magnitude, never a minus sign — burn is not a negative calorie count. The down bars fill with
  `--burn`, a token of its own — not `--move`. `--bar` and `--move` happen to be the exact same
  hex in both themes (an earlier, unrelated coincidence, not a deliberate pairing), so the first
  version of this chart put intake and burn side by side in identical colors and the shape alone
  had to carry the whole distinction. `--burn` is also deliberately not `--ok` — same green
  family, but `--ok` already means confidence-badge-correct, a different concept that happens to
  render near this card. Adding a new token beat reusing one that already meant something else,
  which is exactly how `--bar`/`--move` collided in the first place.
- **The Log ring: moving earns room (Chris, Dec 1, 2026, prototype B + a green Move card).** This replaces the
  two-ring, never-net design described in the next bullet, at Chris's explicit request ("at a glance I just want to see
  if I'm on target, consuming more than I should, or at a deficit"). `dayAllowance(T, mv)`: today's room is the calorie
  target plus `EAT_BACK` (0.5) × the day's burn, half because burn estimates run high; no burn figure (no weight on
  file) adds nothing. `ringSVG(inK, target, earned)` draws one ring on that scale: the stretch past the target in deep
  green (`--earn`), intake in brass, a tick where the plain target ends, and the red overlay past the room. The center is
  what's left (or over) with one status: **✓ Deficit** (at or under the target, which already holds the goal's deficit),
  **On target** (into the earned room), **Over**. Under the ring: "1,844 eaten / 1,626 + 392 moving". The workout strip
  is now the **Move card** (`#workout-strip.move-card`): deep green (`--earn-bg` / `--earn-line` / `--earn-ink`),
  collapsed by default (`state.moveOpen`, not persisted), minutes and total burn on its face, the workouts inside.
  Insights and `computeStats` still judge intake against the plain target. Test: `fuel-ring-test.js`.
- (Before Dec 1, 2026) **Energy out is blue (`--move`), energy in is brass, and nothing nets.** `ringSVG(pct, outPct)`
  draws two rings on one scale (the calorie target): intake clockwise from the top, burn
  counter-clockwise from the top, so the gap between the two ends is the deficit. The center and
  every target check in `computeStats` are intake (`totals.kcal`); `out` and `net` ride along per
  day for the table and the prompts only. A netted ring with a switch was built and rejected — do
  not bring it back without asking.
- **Over target is a proportional red overlay, never a full color flip.** The ring's `.in` circle
  is always `var(--accent)`; when `pct > 1`, a second arc (`arcFromTop`, clockwise from the top)
  paints red over the overage's own share of the circle — 25% over covers a quarter of the ring —
  capped at a full circle past double the target. `macroRow` mirrors this with a second `.over` div
  absolutely positioned over the base fill, sized to `(p - 1) * 100%` from the left. Neither ever
  recolors the base fill or clamps the center number; a whole-ring or whole-bar color swap at some
  threshold was tried first and replaced because it can't show *how much* over, only *that*.
  Protein's theme color (`--protein`) sits close to `--danger` in both palettes, so its overlay
  reads faint against its own fill — known, not a bug; ask before changing the macro palette to fix it.
  `workoutKcal()` returns the source's figure when there is one, a MET estimate
  flagged `estimated` only when a weight is on file, and `null` otherwise; the UI shows minutes
  rather than inventing a number, and a `null` burn nets nothing.
- **Peloton ids come from the row's timestamp** (`wk_pel_<date>_<hhmm>_<kind>`), so re-importing the
  same export adds nothing and a ride the user deleted stays a tombstone. Columns are matched by
  header name, not position. The parser was written against the documented export format; confirm it
  against a real file the first time.
- **`estimateTargets()` is pure and deterministic** — Mifflin-St Jeor, an activity factor, a deficit,
  then protein → fat → carbs → fiber in that order, each with a floor or cap. Keep it that way: the
  sheet shows its reasoning line by line, and a test pins the arithmetic to hand-computed values
  (220 lb, 5'10", 45, male, sedentary → 2,267 maintenance, 1,767 steady). A target below the floor
  (1,500 men / 1,200 women) is flagged, never blocked. **Protein is 0.7 g per lb of goal weight (else 0.6 g per lb), between 100 g and
  `PROTEIN_CAP` (30%) of calories** (Chris, Dec 3, 2026: it was 0.8 g/lb capped at 40%, and on his ~1,626 kcal day the
  cap bound at 163 g, too much to reach inside the deficit; now 122 g). `proteinWhy` says which rule set the number.
  Saved targets don't change until Apply is tapped in the sheet again. `profileContext()` folds maintenance and the
  current target in, so every prompt knows whether the user is cutting and by how much.
- **The goal weight comes from The Howler Pack when it's set there.** The Pack saves it on the phone as `pack_goal_lb` (JSON, shared origin). `withPackGoal(p)` folds it into the profile at the two `estimateTargets` call sites, so `estimateTargets` itself stays pure. When the Pack has a goal, Fuel's own goal box is read-only ("set in the Howler Pack").
- **Protein ideas / Recovery protein** (Chris, Nov 30, 2026). `renderProteinIdeas()` runs in `render()` on today only: a card when you're 15 g+ short of the protein target, or after any workout today (then titled "Recovery protein" with 15–40 g snack-sized ideas). `proteinIdeaFoods` takes up to 2 of your own recent foods (★) and fills from `QUICK_FOODS`, ranked by protein per calorie; tapping one opens the normal `renderProductCard` in a sheet, so nothing logs until Add. The Howler Pack links to `#protein` (handled on open and on `hashchange`), which lands on this card or toasts "Protein is on track today ✓". **Collapsed by default** (Chris, Dec 2, 2026, like the Move card): the face shows the title and "60 g short of 163 g · 4 ideas"; tapping `.pi-toggle` opens `.pi-body` (`state.proteinOpen`, not persisted). The `#protein` link opens it.
- **What should I eat now?** (Chris, Dec 30, 2026). A link under the day's ring area (today only, next to Summarize) and a button inside the Protein / Recovery card open `openEatNowSheet()`: a "solving for" strip of four tiles (Room kcal to the plain target, not the earned room · Protein need · Fiber need · Fat max), then 4 Claude suggestions sized to what's left. Each card (Chris, Dec 31, 2026: "a lot of wasted space") is name + kcal, the P / C / F / Fb line, two bars for how much of the protein and fiber gap it closes, ingredients in two columns, a ⚠ line if it runs past the fat left or the room, steps folded behind "How to make", and the reason sharing a row with its own **+ Add**. Claude returns `ingredients` and `steps` arrays; an older `portion` string still parses. The prompt (`eatNowPrompt`) sends the time, workouts, today's entries in time order and the last 30 recent foods as a stand-in for what's at home; ★ marks ideas built from those. Tapping one opens the normal `renderProductCard`, so nothing logs until Add. Not stored as a record: kept in `eatNowCache` for the session, keyed by `dayFingerprint` + hour, and cleared when one is added. When the At home list has items, the prompt sends them first (and what ran out, as "do not suggest"), asks Claude to build from them (`from_home`, 🏠 on the card) and allows at most one idea that needs something not at home.
- **At home** (Chris, Dec 31, 2026). Record type `pantry`, so it rides backup, restore-merge and tombstones. The id is `pantryId(food)`, a hash of `foodKey` (barcode, else name + brand), so marking a food twice, or on two devices, is one record. `out: true` keeps it on the list under "Ran out", greyed, with Restock; removing it is a tombstone. Four ways in: the **Home** tab in Add (fifth tab, `seg5` narrows the padding to fit 390 px), the **＋ At home** chip on every product card (`homeChip`, so scans, Recent, Quick and search all get it), **Photo a shelf** (`openShelfPhotoSheet`: Claude lists the foods it can see with one typical serving each, `parseShelf` runs them through `parseEstimate` so plain foods get USDA values, and a tick list adds them; low-confidence guesses and foods already on the list start unticked, matched by `pantryOf` or by name; nothing is logged), and **Scan groceries**, `openScanSheet({ pantry: true })`, which adds each product found to the list instead of logging it and restarts the camera. The Home tab's rows override `.quick-item .qinfo`'s flex row with `.quick-item.home-row .qinfo` (same specificity, so the later rule needed the extra class).
- **Groceries: receipts, prices, the Kitchen card** (Chris, Jan 2027: "for use going forward… how much meals actually cost… reminders for food being used, what might need a purchase"; and "use as little of my Anthropic token as possible and leverage this chat"). A receipt is one `purchase` record (id `pur_<date>_<hash of store, date, total, item names>`, so importing the same receipt twice is one record) and each food goes on the At home list with `boughtOn`, `bought` (servings bought = qty × servings per package), `shelfDays` and `costPer` (price ÷ servings). **Everything after that is arithmetic, no Claude:** `costIndex()` (newest price per `foodKey`) prices log rows and meal headers (`entryCost`, `mealCostText`, "≈ … (2 of 3 priced)" when only some are known); `servingsUsed(rec)` counts logged servings of that key since purchase; `kitchenState()` gives **Use soon** (`shelfDays` ≤ 21 and within 2 days of it), **Probably gone** (logged ≥ bought; "Still have it" snoozes 4 days) and **To buy** (marked Ran out). The **🧺 Kitchen** card (today only, collapsed, `state.kitchenOpen`) shows them; "What should I eat now?" tags use-soon items `[USE SOON]` and sends cost per serving. Prices are plain ink, not `--ok` (that means confidence-correct). Branded receipt items keep their label numbers (`from_label` when a brand is present); unbranded plain foods get USDA values.
  Two ways in, from **Add → Home → Receipt**: **Photo the receipt** (Claude with the user's key, `receiptPrompt()`), or **Import from chat**, which takes a file decoded in a Claude chat at no API cost. A `fuel-receipt` file dropped into Settings → Restore opens the same review. **The file a chat should produce** (name it `fuel-receipt-<date>-<store>.json`):
  `{"kind":"fuel-receipt","v":1,"receipt":{"store":"Fry's","date":"YYYY-MM-DD","total":38.41,"notes":"","items":[{"name":"Nonfat Greek yogurt","brand":"Fage Total 0%","qty":1,"price":6.49,"size_label":"32 oz","servings_per_package":5,"serving_label":"3/4 cup (170 g)","serving_grams":170,"kcal":90,"protein_g":18,"carbs_g":5,"fat_g":0,"fiber_g":0,"shelf_days":14,"confidence":"high"}]}}`
  Price is the line total after discounts; skip non-food lines (or mark them `"food": false`); never copy card numbers, loyalty IDs, cashier names or addresses into it.
- **Shared household kitchen** (Chris, Jan 1, 2027: Kat uses Fuel too, and "it's intelligent to know the ingredients and how they get used between us"). `Kitchen` syncs the At home list through the **Howler Pack's own Gist** as a second file, `fuel-kitchen.json` (`{app:'fuel-kitchen', v:1, records}`), using the Pack's `pack_gist_id` / `pack_gist_token` / `pack_me` already on each phone, so there's no setup beyond a per-phone opt-in (`kitchen_share`, the "Share with the household" box on Add → Home). The Pack reads and PATCHes only `howler-pack.json` (checked in ortizzle/howler-pack, Jan 1, 2027), so keep Fuel's file separate and never write that one. Shared: `pantry` and `purchase` records (newest `updatedAt` wins, tombstones kept, `by` = the member who added it) and `kuse` records, one per member per bought food (`kuse_<member>_<hash of key|boughtOn>`: `{member, key, since, servings}`), the servings that member logged since purchase, **never their log**. A phone never pulls its own `kuse` back, so `usageBy(rec)` = own entries + others' `kuse` with `since === boughtOn`; `servingsUsed`, the Kitchen card, the Home rows ("7 of 12 left · you 2, Kat 3") and `tools/digest.js` all count the household. Sync runs 4 s after any `saveData`, on open and on return to the front; a sync with nothing new doesn't PATCH. Test: two Playwright contexts against one routed fake Gist (`kshare.js` in the session scratchpad).
- **Recipes** (Chris, Jan 1, 2027: Kat builds her own recipes and needs "not just the macros and calories, but the serving sizes and types of ingredients, so she can feel confident"). Record type `recipe` (`name`, `servings`, optional `cookedGrams`, `ingredients[{name, label, grams, per (for that amount), group, confidence}]`, `by`), shared through the household kitchen (`Kitchen.shared`). **Add → Recipes**. `openRecipeBuilder`: paste or type the ingredients and Claude breaks them down in one call (`recipePrompt` / `parseRecipe`: amounts **as used, raw or dry**, so every item is `from_label` and the cooked `PLAIN_FOODS` values never apply), or add one of your own foods (At home + Recent) × servings; each row's grams rescale its numbers, and its type (`RECIPE_GROUPS`) is a select. `recipeBreakdown` is the confidence panel: per serving, a serving's size (finished weight ÷ servings, else raw weight), where the calories come from (top 5), by type, and a ⚠ for ingredients with no weight or a low-confidence amount. Logging a serving (`recipeProduct` → `renderProductCard`) makes one ordinary entry with its own copy of the numbers, so editing a recipe never rewrites the past. Delete is two taps, no `confirm()`.
- **House colours** (Chris, Jan 1, 2027: "use our Howler colors so these stand out"). `Kitchen.HOUSES` copies the Pack's `HOUSES` table and `Kitchen.color(mid)` reads each member's `house` (now kept in the Pack cache's `players`). `byChip(mid, verb)` is a solid chip with white text ("Added by Kat", "Recipe by Kat"), readable on both themes; usage lines colour each other member's name. The Pack's earned Gold isn't copied.
- **Kat-ready pass** (Chris, Jan 1, 2027: "as little training and explanation as possible"). **Welcome card** (`renderWelcome`, top of today until done or "Hide this" → `welcome_hidden`): set targets (`targetsAreSet`: `targets_set`, written by Apply, or targets that differ from `DEFAULT_TARGETS`), the Claude key (`openKeySheet` / `keyField`, shared with Settings), and Share the kitchen (only when `Kitchen.available()`). No Deficit badge before anything is logged. **Settings** is You (targets, weight, appearance) · Household (Pack, kitchen, key, backup) · a folded **Advanced** (model, USDA key, notes for Claude about exercise, data tools); build it with `addKids`, since the kitchen row is conditional. **Workouts come only from the Howler Pack now**: the Move button is gone from the capture bar (three buttons), and Peloton import, equipment and Move-minutes are out of Settings (old native workout records still count, and the Move card still opens them). **Protein ideas is retired**: `renderProteinIdeas` only clears its box; the `.eat-now` button ("What should I eat now? · 1,249 kcal left · still need 83 g protein") takes its place, and the Pack's `#protein` link opens that sheet. **Meal tabs** under the ring (Day · Breakfast · Lunch · Dinner · Snacks, `mealTabs`) are on by default (`meal_tabs`; Chris, Jan 1, 2027: "turn meal tabs on"): the ring stays the day, the bars switch to one meal against the day's targets.
- **Add food is one search** (Chris, Jan 1, 2027, from the mockup; it replaced six tabs). `openAddSheet()` lands on `renderSearchTab`: one box over saved meals, recipes, recent foods (daypart and repeats first, as on the old Recent tab), At home items not already in Recent, and `QUICK_FOODS` once something is typed, plus a USDA search button; four `.way-btn`s (Describe, Photo, Scan, Type label). The old panes are sub-screens with "‹ All foods" (`openAddSheet({ tab })` still opens one directly): `recent` is "Select several" (checkboxes, Save a meal), `home`, `recipes`, `quick`, `describe`, `custom`.
- **Meal planning** (Chris, Jan 1, 2027: "a Claude option for AI to generate some meal planning options? Recipe, time, etc"). Add → Recipes → **Plan meals** (`openPlanSheet`): which meal, how many (1–7), servings each, time (≤20 / ≤40 / any), a free-text note; **one** Claude call (`planPrompt`) sized to a share of the daily targets (35% dinner, 30% lunch, 25% breakfast; **Whole day** asks for breakfast, lunch and dinner per day that together make 85–100% of the calories and meet protein and fiber, returned as `days[].meals[]` with a `slot`, flattened with `day`/`slot`; `planDayHead` shows each day's total of one serving of each against the targets), built from the At home list first (`[USE SOON]` early), skipping saved recipes. `parsePlan` runs each meal through `parseRecipe`, so ingredients are recipe-shaped (`from_label`, raw/dry amounts) plus `have`. A plan is a `mealplan` record, shared through `Kitchen.shared` like recipes; the newest shows as a strip on the Recipes screen (`openPlanView`). Per meal: **Save recipe** makes an ordinary `recipe` with `steps` and `timeMin` (the recipe view shows them), **Log a serving** goes through `renderProductCard`. "To buy for this plan" (`planMissing`) puts the missing ingredients on the list as Ran out (`planned: true`), so they show under the Kitchen card's To buy.
- **Weekly digest** (Chris, Dec 31, 2026). A scheduled task ("Fuel weekly digest", Sundays 8:17 PM Arizona) downloads the newest `fuel-*.json` from Drive (Ortiz App Backups › Fuel), runs `node tools/digest.js <file>` (no Claude, no network: the 7 days ending today, so Monday–Sunday against the targets, cost where priced, and the Kitchen card's use soon / probably gone / to buy, same rules as `kitchenState()`), and emails the `subject`/`html` it prints. Keep `tools/digest.js` in step with `kitchenState()` when those rules change.
- **The training profile is context, not a plan.** `profileContext()` is injected into every AI
  prompt. The old hardcoded "training for a half marathon" line is gone — do not put personal
  assumptions in prompt text; they belong in Settings where the user can change them.
- **`.field label` is `display:block` and ties with any `.x label` rule.** A label that needs to be
  flex (the equipment checkboxes) must outrank it — `.checks label.check` — and a checkbox inside a
  sheet needs the global input rule's `min-height: 44px` and padding switched off explicitly.
- **`seedSampleDays` only logs meals that have already happened**, so before the first sample
  meal of the morning today would be blank. It backfills one coffee at the current time —
  without that the preview build looks broken at 6am and day counts drift by one.

## Testing

Harness lives outside the repo (Playwright against headless Chromium at 390×844):
an app suite, install checks, and backup round-trip checks. Serve locally with
`python3 -m http.server 4400` and open `http://localhost:4400/`.
