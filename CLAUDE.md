# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Commands

```bash
npm run dev              # Next.js dev server (Turbopack), http://localhost:3000
npm run build             # next build — static export to out/ (output: "export" in next.config.ts)
npm run start             # serves the static export: npx serve@latest out (next start does NOT work — export mode)
npm run lint               # eslint

npm run electron:dev       # runs next dev + electron concurrently against it (desktop shell, live reload)
npm run electron:build     # next build, then electron-builder -> release/*.exe (NSIS installer)

npm run bible:convert      # node scripts/convert-bible.mjs — converts public/bible/*.xml into public/bible/json/
```

There is no test suite/framework configured in this project.

## Architecture

This is a single-page worship lyrics/Bible presentation app that ships to **both** a browser and a
packaged Electron desktop app from the same Next.js static export (`output: "export"`). There is
effectively one route (`app/page.tsx`) that renders `<LumenApp />`; everything else is client
components under `components/lumen/`.

`components/lumen/` groups by feature: `bible/`, `tour/`, `presentation/`, `layout/`, `modals/`,
`electron-bridges/`, `search/`, `song/`, `hooks/`, `ui/`. `LumenApp.tsx`, `useLumen.ts`, `data.ts`,
and `cx.ts` stay at the top level — the app entry, its one state hook, shared domain types, and a
shared utility, none of which belong to a single feature.

### State: one hook, not context/Redux

`components/lumen/useLumen.ts` is the single source of truth for the entire app — all state
(`LumenState`), derived values (current slide, filtered song list, Bible passage, etc.), and actions
(`addSong`, `createLineup`, `reorderLineupSongs`, `adjustLayoutSize`, ...) live in this one hook.
`LumenApp.tsx` calls it once and passes the whole return value down as a `lumen` prop to every child
component (`{ lumen }: { lumen: UseLumen }`). There is no context provider and no separate state
library — if you need a new piece of state or action, it goes in this hook.

### Persistence: repository pattern, two backends

`lib/repository/` defines an `AppRepository` interface (`loadAll`, `upsertSong`, `upsertLineup`,
`setSongOverride`, `setPrefs`, ...) with two interchangeable implementations, picked at runtime by
`getRepository()` in `lib/repository/index.ts`:
- `indexeddb.ts` — browser backend, raw `indexedDB` API.
- `electron.ts` — thin pass-through to `window.electronAPI` (only present when running inside the
  Electron shell; injected by `electron/preload/index.js`, backed by `electron/db/index.js`).

Both backends store `prefs` as a generic key-value table (JSON-serialized value), so adding a new
persisted preference is just adding a field to `PersistedPrefs` in `lib/repository/types.ts` and
including it in the debounced `setPrefs()` call in `useLumen.ts` — no schema migration needed on
either backend.

### Electron shell

`electron/main/index.js` + `preload/index.js` + `preload/output.js` + `db/index.js`, grouped by
process role; `electron/bibleXml.js` stays at the `electron/` root since it's also imported
cross-boundary by `lib/repository/indexeddb.ts` and `components/lumen/useLumen.ts`. Two things
worth knowing before touching this:
- Persistence uses Node's built-in `node:sqlite` (`DatabaseSync`), not `better-sqlite3` — chosen
  deliberately to avoid native-module rebuild issues; it works out of the box in the bundled
  Electron/Node runtime.
- In production, `main/index.js` serves the static export (`out/`) via a small hand-rolled local
  HTTP server rather than `win.loadFile()` / raw `file://`, because Next's static export emits
  absolute asset paths (`/_next/...`) that break under `file://`. Don't "simplify" this back to
  `loadFile`.

### Tailwind v4 — CSS-first config, and a cascade-layer gotcha

There is no `tailwind.config.js` — theme tokens are defined in `app/globals.css` via `@theme inline`,
aliasing the app's own CSS custom properties (`--bg`, `--accent`, `--panel2`, etc.) into Tailwind
utilities (`bg-panel2`, `text-accent`, `shadow-app`, ...), which is also how `[data-theme="light"]`
theme switching keeps working (the utility re-reads the custom property at use time).

**Important gotcha**: any CSS written outside an explicit `@layer` block is "unlayered", and
unlayered CSS always wins over layered CSS (which is where Tailwind's own preflight/utilities live)
regardless of selector specificity or source order. Global element resets (e.g. the
`input, button { ... }` reset in `globals.css`) must be wrapped in `@layer base` — otherwise they
silently override every Tailwind utility (`color`, `font-size`, `font-weight`, etc.) applied to
those elements via `className`. This already caused one real bug (button text colors/sizes being
overridden) after inline `style` props were converted to Tailwind classes.

`components/lumen/cx.ts` is a 3-line hand-rolled class-joiner. `Interactive.tsx`
(`InteractiveButton`/`InteractiveInput`) are now plain passthrough components — hover/active/focus
styling is native Tailwind `hover:`/`active:`/`focus:` variants, not JS-tracked state.

### Phone remote

`electron/main/remoteServer.js` is a second, separate HTTP server (port 4848+, bound to `0.0.0.0`)
that phones on the same Wi-Fi reach by scanning a QR code made in the sidebar's Phones tab
(`phones/`, desktop only; `state.phonesTabOpen`). Keep it separate from `staticServer.js`, which must stay on
`127.0.0.1`. It serves its own plain HTML/JS page from `electron/remote/`, not the Next app.
- Each QR code is a pairing with its own permissions; the first phone to claim it gets a session
  token and any other phone is refused until it logs out or the operator disconnects it.
- Phone → app: `POST /remote/command` and `/remote/query`; app → phone: Server-Sent Events. No
  WebSocket dependency. Allowed commands and permission checks live in `remoteAccess.js`.
- Only one phone controls the screen at a time (`screenControl.js`); other phones' play commands
  go to an Up next queue. To stop one phone, the laptop pauses it (locks its controls) from the device list.
- Stage screens (`stageScreens.js`, page in `electron/stage/`) ride on the same server under `/stage`:
  read-only pages for the worship team, one secret key per screen in the URL hash. Stage windows on
  this computer instead load from a second, loopback-only server in `remoteServer.js` (random port), so
  showing them never turns on Wi-Fi sharing and turning it off only disconnects other devices. Layouts are saved in
  prefs (`state.stageScreens`) and designed by drag-and-drop in the sidebar's Screens tab
  (`screens/`, desktop only), which also controls the audience output and shows connected displays.
  `hooks/useStageScreens.ts` pushes layouts and the live snapshot (`stage/stageSnapshot.ts`);
  `electron/main/stageWindow.js` opens stage screens full screen on a chosen display. The audience output can show
  on several monitors at once, all with the same slide (`state.outputDisplayIds`, one window per monitor in
  `electron/main/outputWindow.js`); null means never chosen and picks a second monitor (`audienceChoicesOf`).
  Each stage screen's monitor is saved in `displayId`; Present opens every assigned screen with the
  audience output and Stop closes the ones it opened (`hooks/usePresentStageScreens.ts`, `screens/presentPlan.ts`).
  Keys pressed on a full-screen output or stage window are sent back to the operator window
  (`electron/main/presentationKeys.js` → `presentation:key` → `useKeyboardShortcuts`), so arrows move slides and Esc ends the show;
  windows on a second monitor open without taking focus.
  The chord word-splitting in `stage/chordPieces.ts` is mirrored in `electron/stage/stage.js`.
  The stage Countdown piece reads `state.stageTimer` (`stage/stageTimer.ts`, mirrored in `stage.js`); state events carry
  `serverNow` so pages on other devices count down correctly even when their clock is off.
- Chords live in `Section.lineChords` (parallel to `lines`), never in the line text, and are never
  sent to the audience output or the phone.
- Commands are carried out by `hooks/useRemoteControl.ts` with the same `go()`/`patch()` calls the
  UI uses. Pairings live only in memory, so restarting Lumen disconnects every phone.

### Sermons

Sermons (`state.sermons`, own `sermons` table/store) are shown as read-only songs through
`sermonAsSong()` in `sermons/sermons.ts`, so slides, lineups, stage screens and the phone remote
reuse the song paths; `isSermonSongId()` tells them apart. Slide edits on a loaded sermon save into
the sermon, never `songOverrides`.
The Sermons tab (desktop and tablet) is a PowerPoint-style editor in `sermonWorkspace/`, shown by `LumenApp` in place of the
sidebar and slides: a ribbon (`SermonRibbon.tsx`, tabs in `ribbon/`), slide thumbnails with the Sermon ▾ menu, the canvas
(`SlideCanvas.tsx`, type in place, 8 resize handles) and speaker notes; with no sermon open (`state.openSermonId`) it shows
the library (`SermonLibrary.tsx`). Phones keep the plain list (`layout/sidebar/SermonList.tsx`). `useSermonEditor` keeps a
draft and saves it through `saveSermon` 400 ms after each edit; when the saved sermon changes elsewhere (undo, redo) the draft
is replaced. Opening a sermon here never changes what's live; Slide Show puts it live. On the Songs and Bible tabs a loaded
sermon shows `layout/SermonLiveNotice.tsx` instead of its slides.
A sermon slide with no `lookId` shows `sermonDefaultLook` (black, or `WHITE_LOOK` in the light theme), not the service
background, and new text boxes take `sermonTextColor`.
PowerPoint keys and right-click menus live in `slideCommands.ts`, `useSermonShortcuts.ts` and `ContextMenu.tsx`; cut/copied
boxes and slides sit in `sermons/sermonClipboard.ts`, whose imported pages aren't deleted until something else is copied.
Dragged boxes snap to the slide's middle and other boxes (`sermons/slideGuides.ts`, Alt turns it off). Several boxes can be
selected (`selectedBoxIds`: Ctrl+A, Shift/Ctrl+click, dragging a rectangle); the last picked is the one the ribbon shows.
The slide list selects several slides the same way (`selectedSlideIndexes`, always including the current slide).
Imported Canva/PowerPoint pages (`sermons/slideImport.ts`, zips via
`fflate`) are stored as custom backgrounds with `forSlide: true` and set as the slide's `lookId`; they're
hidden from the Media library (`pickableLooks`), kept last in `allLooks` so they're never a default, and
deleted as soon as a sermon save or delete leaves them unused, with a startup sweep as backup (`sermons/slideMedia.ts`). `Sermon.slideFit` (Fit by default, Fill, Stretch) sets
how its pages fill a screen of another shape; `allLooks` copies it onto each page as `slideFit` for `LookBackground`. `Section.videoPlayback` makes a
slide's video play once or loop and with sound; only the audience output plays sound, and only its
first window when several monitors are used. `Section.transition` overrides the global transition for that slide
(`liveTransition` in `useLumen`).
`Section.textBoxes` (drawn by `presentation/SlideTextBoxes.tsx`) replaces `lines` on screen; `lines` still mirror the box
text (`linesFromTextBoxes`) for stage screens, search and phones. New slides come from `SLIDE_LAYOUTS` (empty boxes show
their `placeholder` in the editor only); a plain slide becomes boxes when its text is first edited (`designFromPlain`).
`Section.animations` is a PowerPoint-style ordered list (entrance/emphasis/exit/blank, On Next/With/After previous,
by line/word/letter) built in the ribbon's Animations tab and the Animation Pane; `[[word]]` in a
box is a fill-in blank with its own entry. Slides without the list read the older per-box `animation`/`appearOnNext`
(`animationsOf`). `buildTimeline`/`boxStatesAt` in `sermons/slideAnimation.ts` turn it into Next steps; Next/Previous step
through them first (`state.reveal` in `go()`), and the audience output gets `revealStep` and `animations`.
One sermon exports to a `.lumensermon` file (the lineup file format with no lineups, `decodeLineupFile(file, "sermon")`)
with the pictures and videos it shows; importing asks to replace or keep both when a different copy is here
(`sermons/sermonTransfer.ts`, `hooks/useSermonTransfer.ts`).

### Bible data

`public/bible/json/*.json` + `manifest.json` are pre-converted; the source `.xml` files are not
checked into the repo (only dropped into `public/bible/*.xml` when adding a new translation).
`scripts/convert-bible.mjs` converts all `.xml` files it finds in `public/bible/` and **merges** the
result into the existing `manifest.json` by translation `code`, so converting one new file doesn't
wipe previously-converted translations. `BOOKS` in that script is the only source of book names —
the XML format numbers books 1–66 but never names them.

### Layout panels & resizing

`Sidebar`, the Previous/Next preview column (in `MainPanel`), and the slides strip (`SlidesStrip`)
are independently resizable (drag handles via `ResizeHandle.tsx`) and independently
show/hideable from Settings (`state.layoutVisibility`, toggled via `toggleLayoutPanel`). Sizes live
in `state.layoutSizes` and persist through the same `prefs` mechanism described above.

## Conventions

- Libraries are allowed. Add a well-maintained npm package when it saves real work or handles a
  file format properly (e.g. PDF, `.docx`, `.pptx`, zip), instead of hand-rolling it. Existing
  hand-rolled pieces (`cx.ts`, the Bible XML parser, the raw `indexedDB` wrapper) can stay as they are.

- No single-letter variable/parameter names (`i`, `s`, `v`, etc.) — use descriptive names
  (`songIndex`, `previousState`, `lumen`). This was an explicit, deliberate change from the
  original scaffold; keep new code consistent with it.

### Comments

Keep comments short — one line, stating what the function or block does. Do not write multi-line
comments explaining history, rationale, edge cases, or bugs avoided; if that context matters, put
it in the commit message or PR description instead. If a function's name and signature already
make its purpose obvious, skip the comment entirely.

- Good: `// Evicts the oldest cache entry once the limit is exceeded.`
- Avoid: paragraph-length comments walking through why a piece of code exists or what it once
  looked like.
