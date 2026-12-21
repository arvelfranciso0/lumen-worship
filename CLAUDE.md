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

`components/lumen/` groups by feature: `bible/`, `tour/`, `presentation/`, `layout/`, `modals/`, `workspace/`,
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

### Preview and live

Browsing never changes the screen. `state.mode/songId/idx/book/chapter/liveLineupId/liveEntryId` are what's live; each sidebar
tab keeps its own preview in `state.views` (`ViewTarget`, not saved; helpers in `song/liveView.ts`). The Bible tab always shows a
chapter (`browsedBible`: its preview, else the last one shown). Clicks (single or double) in Songs, Lineups, Bible chapters and verses, the phone sermon list,
global search or a typed reference (`previewPatch`) only open a preview; in a preview a slide click only selects it (`pickViewSlide`, the first
until then) and only Go live or Enter puts it on screen (`goLive`/`goLiveFromView`, `goLivePatch`; from a lineup it becomes the
running set); a slide click in the grid of what's live moves the screen. A preview's `slideIndex` is that selection (also set
by a search hit, typed verse or verse number); a verse of the chapter already on screen goes
live at once. `useLumen` returns `song`, `slides`, `bible`, `lineupScope`, `songBaseSections` and the slide-editing
actions for what the grid shows, with `view`/`isPreview` and `viewLook`/`viewLyricStyle`/`viewLyricScale`/`viewLyricFamily`;
`live` (`song`, `slides`, `bible`, `lineupScope`), `idx`, `cur`, `nxt`, `prv`, `look` and `lyricStyle` are what's on screen,
and `go()`, the output, stage screens and phones only use those. A stored view equal to what's live counts as none, so the song
editor pins `views[tab]` to the song it edits and keeps it if the screen moves on. Before Present (`presenting || outputEnabled` false) nothing is on screen: every tab's grid is a selection (`view` defaults to
what's live at `idx`), slide clicks and Next/Previous/arrows (`go` returned by `useLumen` is `stepSelection` then) only move the
selection, the Live Output box says Not presenting, and Present/F5 (`presentSelection`) puts the selection live and starts the
show. Phones still use the live `go()`, but before Present they see "Not presenting" (`presenting: false` in their live
state, `notPresentingState`) with Prev/Next/Blank/Black off, and their Show only sets what Present will start; stage screens
name no song and show no slide, and the Screens tab's audience preview says Not presenting (`AudiencePreview`, except in the
background framing editor). While a slide's video plays, the phones' screen picture refreshes every second
(`VIDEO_CAPTURE_EVERY_MS` in `remoteServer.js`) instead of settling; a phone downloads it only while it's shown (`loadScreenPicture`), once for both views. The sermon editor's End Show appears only while that sermon is on screen. A sermon put on screen while a
lineup is running keeps the lineup's place (`servicePlaceOf` in `song/liveView.ts`: the live entry, or `state.pausedService`), so End Show becomes End Sermon,
also beside Stop in the live column (`canEndSermon`, `endSermon`): the show keeps running and waits, with no words, before the lineup's next item
(`endSermonPatch`, idx `PAST_START_INDEX`) until Next. Stop and Esc always end the whole show. The live column shows "On screen: …"
with Show slides (`showLive`); lists mark what's on screen with `ui/LiveBadge.tsx` while presenting.
The live column's Screen controls (`presentation/ScreenControls.tsx`, actions in `screenClears.ts`, keys B, G, Shift+B, L) are
Clear text (`blank`), Clear background (`clearBackground`, words on black), Black and Logo (`logo`, the background `logoLookId`
shown with no words; persisted pref), plus Show all; none but `logoLookId` is saved. `useLumen` resolves them once into
`audienceLook`, `audienceLayers` and `hidden` (Blank, Black or the logo), which the output payload, `LiveOutputBox`,
`AudiencePreview`, `PresentationOverlay` and stage screens use; the saved `state.audienceLayers` stays the output's setup.
Before Present the output box shows the selected slide faded as Ready. While presenting it has a red frame, names what's cleared,
and its header shows the time and how long the show has run (`ServiceClock`, `state.presentStartedAt`). With a lineup running,
`ServiceQueue` lists its next items; a click opens that item's preview in the Lineups tab. The Screens list (`StageScreensStrip`)
shows a thumbnail only for screens that are showing and one line for the rest.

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
  Electron/Node runtime. Startup opens it through `electron/db/openDatabase.js`, which renames a damaged
  `lumen.db` to `lumen.db.damaged-<time>`, starts an empty one and tells the operator. It closes on `will-quit`,
  not `before-quit`, so what a window saves as it closes (`beforeunload`) still reaches it.
- In production, `main/index.js` serves the static export (`out/`) via a small hand-rolled local
  HTTP server rather than `win.loadFile()` / raw `file://`, because Next's static export emits
  absolute asset paths (`/_next/...`) that break under `file://`. Don't "simplify" this back to
  `loadFile`.
- Uploaded backgrounds are served by the `lumen-media://` protocol (`main/mediaProtocol.js`) with byte-range
  support (`main/byteRange.js`); videos need it to seek and loop. Output and stage windows set
  `backgroundThrottling: false` and native window occlusion is turned off, so an unfocused output keeps playing;
  `BackgroundVideo` in `presentation/LookBackground.tsx` also restarts a looping video that stops on its own.
- Updates (`main/updater.js`) download while Lumen is open and install with no wizard after it closes. `hooks/useUpdateRestart.ts` offers
  Restart now / Later once per version, never while presenting, typing or behind a dialog; Later installs on the next normal close.
  Restart now closes the operator window first and runs `quitAndInstall(true, true)` on `will-quit`, because the installer force-closes a
  running app; keeping Lumen open at the unsaved-changes question (`useCloseGuard`) cancels it.
  Opening Lumen while it still installs (`main/installingMessage.js`, a marker file plus the running installer) shows a message from a separate
  PowerShell process, since the installer closes anything started from Lumen's folder; it opens Lumen once the installer ends.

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
  go to an Up next queue. To stop one phone, the laptop pauses it (locks its controls) from the device list;
  a paused phone can't log out, so it can't unlock itself by reconnecting.
- A page pushed out by the stream limit (3 per phone, 24 per stage screen) gets `ended: replaced` and stops reconnecting.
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
  The livestream source for OBS is a stage screen with `kind: "overlay"` (`createOverlayScreen`, `OVERLAY_PRESETS`), one Browser
  Source that shows songs and Bible verses as words (a lower third) and a sermon as its real slide (`SlideSourceSettings.content`:
  `sermons`, or `none` for nothing). Its designer has Song, Bible verse and Sermon tabs (`StageDesigner`): songs fill the Lyrics and
  Song title pieces, Bible verses the Bible verse and Bible reference pieces (overlay-only kinds `verse`/`reference`;
  `OVERLAY_PIECE_GROUPS`, so the sets may share a place), plus Section for both, with an optional bar behind each (`StageElement.box`)
  and `overlay` settings (font, shadow, outline, fade; `screens/OverlayPanel.tsx`); the Sermon tab places the slide
  (`screens/SlideFrameEditor.tsx`) and sets it up (`screens/SermonSlidePanel.tsx`). Sermons send no words.
  `stageScreens.js` sends it only `current`, `songTitle`, `contentKind` and `hidden` (the stage state's `hidden`: Blank, Black or not
  presenting, plus its own Hide). Its address on this computer, `/slide?id&key` on the loopback server, redirects to Lumen's own app
  (`resolveAppUrl`) at `?slide=1`, where `presentation/LivestreamApp.tsx` draws the real slide with `AudienceSlide` (from
  `OutputWindowApp.tsx`) inside the frame dragged in the Screens tab (`SlideSourceSettings.frame`, `screens/SlideFrameEditor.tsx`,
  `slideFrameStyle`), else the words with `stage/OverlayWords.tsx`, on a transparent page, so OBS keeps the source full size. OBS on
  another computer uses `/stage?overlay#id.key` (`electron/stage/`), which shows only song and Bible words, nothing for sermons;
  that page sends itself to `/slide` when opened on this computer. Older `kind: "slide"` sources load as livestream sources with no word pieces, and older sermon word pieces are dropped (`migrateStageScreens`, `sanitizeScreens`).
  `useLumen` sends the `OutputState` while one shows slides, even with no projector; `stageScreens.js` passes it on as `slide` events to
  local pages only (null unless presenting, not hidden, a sermon and `content` is `sermons`), rewriting `lumen-media://` links to the loopback
  server's `/media/<file>?id&key`, and forwards the operator's video commands. With scene switching on and OBS's Page permissions
  set to Advanced, the page calls `obsstudio.setCurrentScene` when the content changes between a sermon and anything else (`stage/obsScenes.ts`).
  The loopback server tries ports 4870–4879 first so the address stays the same, and starts as soon as a livestream source exists.
  Present never opens one.
  The stage Countdown piece reads `state.stageTimer` (`stage/stageTimer.ts`, mirrored in `stage.js`); state events carry
  `serverNow` so pages on other devices count down correctly even when their clock is off.
- Chords live in `Section.lineChords` (parallel to `lines`), never in the line text, and are never
  sent to the audience output or the phone.
- A sermon on screen gives the phone a presenter view: a JPEG of the audience window (`outputWindow.capture`, served at
  `GET /remote/screen`, refreshed after each state push and announced by the `screen` event), Slide n of m, a timer, and its
  speaker notes only with the `notes` permission (off for new QR codes; `stateFor` strips notes otherwise). With `draw`, its pen
  opens the picture full screen in landscape (turned by CSS on an upright phone) with Undo, Redo, Clear and Prev/Next; it posts the
  whole drawing to `POST /remote/ink` (`cleanInk`: 0–10000 coordinates, set colors), which needs screen control and the slide on
  screen (`slideKey`, from `liveSlideKey`), and the output draws it with `presentation/InkLayer.tsx`. A new slide clears it.
  The live state carries `revealStep`, so animation steps reach the phone; after a change the server keeps taking pictures every 300 ms
  until two in a row match (1.5–8 s, every second after the first 1.5 s), so transitions and animations end up in the picture. No pictures are
  taken while every connected phone watches the live video (`streamingPairings`), and the last one is dropped once no sermon is presented.
  While it's presented, live video replaces that picture on the phone (WebRTC, no STUN): the phone posts an offer to
  `POST /remote/stream` (`startScreenStream` in `remote.js`) and `main/screenStream.js` has a hidden window (`electron/screenStream/`,
  preload `preload/screenStream.js`) capture the first audience window (`getMediaSourceId` with `chromeMediaSource: "tab"`) and answer,
  one connection per pairing, four at most. `WebRtcHideLocalIpsWithMdns` is off and `withLanAddress` (`main/streamSdp.js`) swaps any
  `.local` name for the address the phone used. The pictures show until the video plays and whenever it can't connect.
  Phones never see other sermons: the Sermons tab shows only the one on screen, and `useRemoteControl` lists and plays only it.
- Tapping a song, lineup item or Bible verse on a phone opens a preview sheet (its slides from the `songSlides` /
  `lineupEntrySlides` queries; a verse shows its text); the person on the phone picks a start slide (`slideIndex` on the
  play commands) and Show puts it on screen, or Get ready while paused. Next, Previous, Blank, Black and the Live tab's slide
  taps stay instant.
- A slide with its own video (`hasVideo` in the live state) gets a play bar per video on the phone (`renderVideo`), inside each video on the screen picture (`placeVideoBars`, from `VideoState.area`; a tap on a video shows its bar and hides the others, `tapVideoAt`) or listed when there's no picture: it sends the `video`
  command (the `slides` permission and screen control, like Next), which the laptop runs with `sendLiveVideoCommand`; the first
  audience window's report reaches phones straight from the main process as the `video` event (`pushVideoStatus`), every 2 s or on a change (`videoStatusNews`); the phone moves the time along in between.
  The pen's full-screen view shows the same bars inside its picture, where a tap works them instead of drawing a dot.
- The phone's bottom controls fold down to a Show controls bar (`setControlsHidden` in `remote.js`, remembered in the phone's
  localStorage).
- Commands are carried out by `hooks/useRemoteControl.ts` with the same `go()`/`patch()` calls the
  UI uses. Pairings live only in memory, so restarting Lumen disconnects every phone.

### Editor workspaces (shared pieces)

The Sermons and song editors are built from the same parts in `workspace/`: `Ribbon` (tab row + 88px command panel, with an
optional actions slot), `RibbonParts` (groups, buttons, galleries, menus, number boxes), `ribbonIcons`, `BackgroundTile`,
and `SlideRail` / `SlideRailItem` / `SlideRailHeader` (the slide list on the left). Build new editor UI from these rather
than copying their markup, so both editors look and behave the same.

### Song workspace and per-song design

On desktop and tablet, Upload song and Song ▾ → Edit song / Design open `songWorkspace/SongWorkspace.tsx` in place of
the library and slides (`state.songEditorOpen`, tab in `state.songEditorTab`); phones keep `modals/SongEditorModal.tsx`.
Both use `useSongEditorForm`, which holds the draft (slides with their designs + the song's style) and its own undo/redo.
The workspace runs the Sermons slide editor on that draft (`useSlideEditor` with a `SlideSource` whose `save` writes the
draft) and reuses the Sermons ribbon tabs after its own Templates tab, where new songs open (`SongTemplateGallery.tsx`:
`SONG_TEMPLATES` in `song/songTemplates.ts`, a moving background plus lyric font and style, grouped by label with a color dot
per tint; `songTemplateOf` finds the template and tint a design came from; picking one goes on to Lyrics when there are no
words yet; a card opens a preview with the moving background and its colors, and Use this template picks it; above them,
My templates (`MyTemplates.tsx`) are the user's own: `state.userSongTemplates`, a persisted pref (`song/userTemplates.ts`,
cleaned on load), saved by the Save as template button beside Close or the Design tab's Save as Template (`templateStyleOf`: the song's `SongStyle`,
with the background every slide shares in its place), with Rename, Export and Delete on right-click or ⋯, after an Import template card; Export and Import
(`hooks/useSongTemplates.ts`) use a `.lumentemplate` file, the lineup file format carrying `songTemplates` and the uploaded
backgrounds they use; importing skips a template already here with the same name and design and numbers a clashing name), then Lyrics (details and lyrics; .txt import, section names; Next goes on to Home once there's a title and words), Home (the same Font and
Paragraph groups as sermons; a plain slide's clicked lyrics become a box when formatted), Insert (backgrounds live here in both
editors, `ribbon/BackgroundGroup.tsx`: a gallery and a More menu, `workspace/BackgroundMenu.tsx`, with no apply
buttons), Design, Transitions, Animations,
Playback for video slides, and Chords (`song/chordSheet.ts`). Design in both editors is PowerPoint-style themes
(`SLIDE_THEMES` in `song/slideThemes.ts`, tiles in `workspace/ThemeTile.tsx`): in a song a theme is its `Song.style`,
in a sermon `themedSections` gives every slide the theme's background and its boxes the theme's font and color
(imported pages keep theirs; the sermon's first tile, Plain, removes the theme). In a song the Lumen theme is "no design
of its own" (`style: null`). There is no user-set default design.
A theme's colors are the color scheme of its background (`LOOK_SCHEMES`/`schemeOfLook`); Variants are other backgrounds of the same
theme (`THEME_VARIANTS`). Customize has Colors (`COLOR_SCHEMES` in `sermons/themeColors.ts`; `recolorSections` swaps every scheme
tone, shades and tints included, and stores the scheme in `Section.colorScheme`, unset = Office), Fonts (`FONT_PAIRS`: heading font
for boxes ≥ 6.5, body for the rest), Effects and Background Styles (12 generated `style-<scheme>-<n>` looks per scheme in `allLooks`,
not `pickableLooks`). `Look.light` marks a light background so text on it turns dark. The Font Color, shape and table galleries show the
slide's scheme (`editor.themeColors`, `editor.shapeColors`, `quickStylesFor`, `tableStylesFor`).
Typing lyrics merges into the slides with `mergeLyricsIntoSlides`, keeping designs of matching slides. The slide list's right-click menu has Split Slide in songs only (`SlideDisplay.canSplitSlides`); it and the grid's scissors use
`splitSection` (`song/slideSplit.ts`), which keeps the slide's design and splits a designed slide's lyrics box at its middle line. Nothing saves until
Save (or Ctrl+S), which calls `saveEditedSlides` (edit) or `addSong` (new) and keeps the workspace open (a new song carries on as
that song being edited); Save shows Saved with nothing changed, Discard (`form.revert`) goes back to the last save, and Close leaves. Both editors' Save sits at the right of the tab row (`workspace/EditorActions.tsx`);
neither has Undo/Redo buttons of its own: while one is open, the header's Undo/Redo and Ctrl+Z act on its draft (`workspace/undoTarget.ts`;
the sermon editor falls back to the app's history when its draft has none).
A song's own design is `Song.style` (`SongStyle`: font, lyricStyle, scale, lookId), stored only in `songMetaOverrides`
(so no migration). Without it the song uses `defaultSongStyle`: Lumen's design (`SYSTEM_SONG_STYLE` in
`song/songStyle.ts`) on `sermonDefaultLook`, so black or white by the app theme. Its lyrics have no color of their own:
every renderer passes them through `lyricStyleOn(lyricStyle, look)` (`presentation/stage.ts`), dark only on the white
background and white on any other, like PowerPoint's automatic text color, so a slide's own background keeps light text.
A lyric outline comes from `lyricOutlineStyle` (same file): sized in em and drawn behind the letters, so small previews stay readable.
Its text boxes swap only on the default background (`boxesOnDefaultBackground`, `SlideDisplay.boxTextColor`).
Moving backgrounds (`media/motionBackgrounds.ts`) are built-in looks drawn as animated SVG data URLs (SMIL), one per design
and tint (`motion-<design>-<tint>`); `Look.still` is the same picture without animation, which `LookBackground` shows
wherever `preview` is set, so only the live screens move. There `MotionSvgBackground` steps the SVG by hand and `ShaderBackground` draws
at about 30 frames a second (`presentation/motionFrames.ts`), because a CSS-background SVG redraws at the screen's full refresh rate and starves
a wireless screen share. The operator's `LiveOutputBox` shows the still frame of a moving or looping background (a slide's own video still plays),
and Performance mode (`still` on `LookBackground`) holds them on one frame on the audience screen too. Only each design's own tint is in `pickableLooks`.
Designs with a `shader` (`media/shaderDesigns.ts`: GLSL fragment shaders sharing one header) are drawn by WebGL instead
(`presentation/ShaderBackground.tsx`, `shaderRenderer.ts`): live screens run a canvas capped at the design's `maxPixels`, and every
preview shows a still frame drawn once on one shared WebGL canvas and cached; their `css` is a plain gradient shown until then.
The old `look`/`font`/`lyricStyle`/`scale` prefs are no longer read. The Media tab only shows, uploads and deletes
backgrounds (on desktop it fills the sidebar and slides area, `showMediaPanel` in `LumenApp`); they're applied from the editors' Insert tab or the toolbar's Background ▾ (`layout/BackgroundDropdown.tsx`).
In a song it sets the current slide (`setSlideLooks`, lineup-scoped like other slide edits) and has Apply to All, Apply to
All <group> Slides (the current slide's name, or its section type when the grid groups by type; `sameGroupSlides`) and Apply to Remaining; in the Bible it sets `state.bibleLookId` (persisted pref; null is the default) for every verse.
The Media tab's Templates view (`state.mediaView`, `modals/MediaTemplates.tsx`) groups the user's own Song templates and Sermon
templates with the editors' sections; using one starts a new song with that design (`state.newSongStyle`, read by `useSongEditorForm`) or a new sermon.
On the canvas a plain slide's lyrics select like a box; dragging or resizing them turns them into a
box the same size (`designFromPlain` with a font size, `PLAIN_TEXT_AREA`). `useLumen` resolves the live song's `songStyle` and exposes `lyricStyle`, `lyricScale`, `lyricFamily` and
`look` for it; use those when drawing the live song. The main toolbar has no style controls (only Song details, Group and
Song ▾); the app's tab bar stays above the song workspace and asks before discarding unsaved changes
(`songWorkspace/songEditorLeave.ts`); closing the window asks too, and waits for a running import (`hooks/useCloseGuard.ts`, `hooks/closeHold.ts`).
Global search (`search/globalSearch.ts`) covers songs (by title, artist, tags, CCLI or any lyric line, which the result then quotes), sermons, Bible verses, lineups and backgrounds; its background results open the Media tab.
The Songs tab, the lineup builder, the sidebar's lineup library and phones find songs by lyrics too (`songSearchText` in `useLumen`).
Sermon slides use `defaultSongStyle` / `defaultLyricFamily`. Bible verses use `state.bibleDesign` (persisted pref, `bible/bibleDesign.ts`),
set from the Bible toolbar's Text ▾ (`layout/BibleDesignDropdown.tsx`): font, size, Change Case (the editors' `changeCase`, applied to the
verse text by `bibleVerseSlide`), color, outline, alignment, line spacing, the reference's
place, size, book names and translation, and verse numbers. `bibleVerseSlide` builds every verse slide; each carries a `Slide.textLayout`
(`SlideTextLayout` in `presentation/stage.ts`, also sent in `OutputState`) that every renderer passes to `stageLineStyle`, `fitForLines` and
`SlideCaption`; its `fitToArea` sizes a verse by its whole length so long ones shrink to fit, never past the chosen size.
Slide pictures (`SlideStage`, `SlideTextBoxView`, the editors' `SlidePictureView` and the grid's `SlideCardPicture`) are memoized, so pass them stable props, not objects rebuilt on every render.
`setSongMetaOverride` saves the whole merged patch, because both backends replace the stored patch.

### Sermons

Sermons (`state.sermons`, own `sermons` table/store) are shown as read-only songs through
`sermonAsSong()` in `sermons/sermons.ts`, so slides, lineups, stage screens and the phone remote
reuse the song paths; `isSermonSongId()` tells them apart. Slide edits on a loaded sermon save into
the sermon, never `songOverrides`. A sermon on screen stays on the same slide when its slides are added, moved or
removed (`slideIndexAfterSave` in `song/navigation.ts`, called by `saveSermon`). Deleting the song or sermon on
screen loads the first built-in song at `PAST_START_INDEX`, so nothing shows until Next; Next and Previous in a
lineup pass over entries whose song was deleted.
The Sermons tab (desktop and tablet) is a PowerPoint-style editor in `sermonWorkspace/`, shown by `LumenApp` in place of the
sidebar and slides: a ribbon (`SermonRibbon.tsx`, tabs in `ribbon/`), slide thumbnails, the canvas
(`SlideCanvas.tsx`, type in place, 8 resize handles) and speaker notes. The ribbon's first tab, File, is PowerPoint's backstage
(`SermonBackstage.tsx`, `sermonRibbonTab: "file"`), shown over the editor (Esc or ← goes back; `useSermonShortcuts` ignores keys
under it) and on its own when no sermon is open (`state.openSermonId`). Its rail has Home (a New row and Recent, `recentSermons`/
`modifiedLabel`), New, Open, Import and, with a sermon open, Info (the sermon's Name field, which renames it, and Delete), Export (names the open
sermon) and Close. Slide Show → Add to Lineup (`ribbon/AddToLineupMenu.tsx`) adds the open sermon to the end of a lineup or starts a new one with it. Recent rows and Open cards have a right-click / ⋯ menu (Open, Rename…, Export…, Delete…) for any sermon. New offers
Blank plus templates (`SERMON_TEMPLATES` in `sermons/sermonTemplates.ts`) grouped by `label` (`SERMON_TEMPLATE_LABELS`), one row
per label until Show more (`workspace/TemplateSections.tsx`, shared with the song templates); picking one creates and opens the sermon at
once, named "Sermon N" (`nextSermonName`) and dated today, with no dialog. Six classic ones that share slide layouts, `DESIGNED_TEMPLATES`
(`sermons/designedTemplates.ts`), each with its own layouts and shapes, and `LABELED_TEMPLATES` (`sermons/labeledTemplates.ts`): content
specs laid out by one of the kits in `sermons/kitLayouts.ts` (split, frame, band, circle, bold, card, minimal, corner) in a palette.
Shared pieces are in `sermons/templateParts.ts`. A template card opens a preview first (`TemplatePreview.tsx` in the shared `workspace/TemplatePreviewFrame.tsx`, which the song templates use too: its slides, ‹ › and ←/→ to the
other templates, then Use this template). A sermon remembers its template (`Sermon.templateId`) and `untouchedKey`, the `slidesKey` of its
slides as made (both are SQLite columns; `saveSermon` keeps them unless the draft names them). While the slides still match (`isUntouched`),
the editor shows a Templates tab after File (`SermonTemplatesTab.tsx`, in place of the canvas) whose templates replace the whole sermon
(`switchSermonTemplate`); the first slide edit hides it, and undo brings it back. New Slide (Home and Insert) lists the template's own slides
(`NewSlideMenu templateId`), built fresh by its `build`, above the plain layouts. Home shows one row (the first of each label); the gallery, sermon grid and `useNewSermon` live in `SermonLibrary.tsx`. Phones keep the plain list (`layout/sidebar/SermonList.tsx`). `useSermonEditor` edits the sermon's
unsaved copy (`state.sermonEdits`, memory only, logic in `sermons/sermonEdits.ts`, held by `sermonWorkspace/useSermonEdits.ts`), written 400 ms
after each edit; the saved sermon, and so the screen, changes only on Save (the tab row's Save button or Ctrl+S), Present or Show This Slide.
The copy survives tab switches and opening other sermons (lists tag it Unsaved), closing Lumen asks, and Discard drops it; a change to the
saved sermon made elsewhere (a template switch, global undo) replaces it. Opening a sermon here never changes what's live; Slide Show puts it live.
While an editor is open, the live column's Present button and F5 start that editor's document from slide 1 instead of what's live
(`workspace/presentTarget.ts`, `useRegisterPresentTarget`): the open sermon, or the song being edited, which is saved first
(`useSongEditorForm.submit` returns false when it can't be saved, e.g. a new song with no title). On the Songs tab, with no preview, a live
sermon shows `layout/SermonLiveNotice.tsx` instead of its slides. The live column (`PreviewPanel`) shows the
speaker notes of the live slide and the next one (`presentation/SlideNotes.tsx`), above the service-wide Operator notes.
A sermon slide with no `lookId` shows `sermonDefaultLook` (black, or `WHITE_LOOK` in the light theme), not the service
background, and new text boxes take `sermonTextColor`.
PowerPoint keys and right-click menus live in `slideCommands.ts`, `useSermonShortcuts.ts` and `ContextMenu.tsx`; cut/copied
boxes and slides sit in `sermons/sermonClipboard.ts`, whose imported pages aren't deleted until something else is copied.
Dragged boxes snap to the slide's middle and other boxes (`sermons/slideGuides.ts`, Alt turns it off). Several boxes can be
selected (`selectedBoxIds`: Ctrl+A, Shift/Ctrl+click, dragging a rectangle); the last picked is the one the ribbon shows.
Boxes sharing `SlideTextBox.groupId` are a group (`sermons/slideGroups.ts`): Group/Ungroup/Regroup in Home → Drawing → Arrange,
the right-click menu and Ctrl+G / Ctrl+Shift+G (`useSermonShortcuts`). A click selects the whole group, which moves and resizes as one
(the frame in `SlideCanvas`); a second click picks one box inside it. Copies get new group ids.
The slide list selects several slides the same way (`selectedSlideIndexes`, always including the current slide).
Slide-level commands (background, transition and its duration, slide video playback, Darken) change every selected slide in one edit
(`editor.updateSelectedSections`); use it, not `updateSection`, for any new slide-level command.
Imported Canva/PowerPoint pages (`sermons/slideImport.ts`, zips via
`fflate`) are stored as custom backgrounds with `forSlide: true` and set as the slide's `lookId`; they're
hidden from the Media library (`pickableLooks`), kept last in `allLooks` so they're never a default, and
deleted when a sermon save or delete leaves them unused, unless undo, redo or the clipboard could bring them back; those
wait for the startup sweep (`sermons/slideMedia.ts`, `deleteUnusedSlidePages`). `Sermon.slideFit` (Fit by default, Fill, Stretch) sets
how its pages fill a screen of another shape; `allLooks` copies it onto each page as `slideFit` for `LookBackground`. `Section.videoPlayback` makes a
slide's video play once or loop and with sound; only the audience output plays sound, and only its
first window when several monitors are used. A slide without its own `Section.transition` (every Bible verse, and songs and sermons by default) cuts with no transition
(`DEFAULT_TRANSITION`, `liveTransition` in `useLumen`); there is no app-wide setting. Transition types are listed once in `TRANSITION_TYPES` (`hooks/useSlideTransition.ts`); each has a
`lumenTrans*` entrance and a looping `lumenPreview*` picker animation in `app/globals.css`, and labels in `TRANSITIONS` (`presentation/transitions.ts`). The Design tab's Darken sets `Section.backgroundDim` on the selected slides; every renderer
gets the slide's background through `slideBackgroundOf`/`withSlideDim` (`presentation/slideBackground.ts`), and a slide without
it keeps the older per-background `state.backgroundDim`, which nothing sets anymore.
A box can also be a shape (`shape`, `fill`, `outline*`, `effect`, flips; catalog and Quick Styles in `sermons/slideShapes.ts`, drawn by
`presentation/SlideShapeLayer.tsx`; a plain box with a fill or outline draws as a rectangle) or a table (`table` cells, whose
text mirrors into `text` with `tableText`). They're added from the Sermons ribbon only: Home → Drawing (`ribbon/DrawingGroup.tsx`,
`HomeTab drawing`) and Insert → Table (`ribbon/TableMenu.tsx`, `InsertTab tables`); the song editor keeps its Arrange group.
Selecting a table adds the Table Design and Table Layout tabs (`ribbon/TableDesignTab.tsx`, `ribbon/TableLayoutTab.tsx`);
table styles, row/column edits and inner resizing live in `sermons/slideTables.ts` (`tableCellLook`, `columnWidths`/`rowHeights`
shares, `merges` with `mergeTableCells`/`splitTableCell`, which never cut a merged cell), the cell last typed in is `editor.tableCell`,
cells picked by dragging or Shift-click are `editor.tableRange`, and Table Design's Eraser (`editor.tableEraser`) merges the cells
on either side of a clicked line; its Draw Table pen (`tableTool: "draw"`) splits a cell with `splitColumnAt`/`splitRowAt`, which add
a track and merge the other cells across it (Split Cells uses `splitTableCellInto`).
A cell's own text format is `cellStyles` (alignment, bold, italic, underline, strike, shadow, spacing, color, size, font); Table
Layout's Alignment goes through `editor.styleSelection`/`styleBoxes` (`styleTableCells`): to the cells picked or being typed in,
otherwise to the whole table, which clears the cells' own values. Home → Paragraph and Table Layout → Alignment share the
buttons in `ribbon/TextAlignment.tsx`: left/center/right/justify, and top/middle/bottom (`SlideTextBox.verticalAlign`, unset is the middle).
Text is formatted per letter and per line, as in PowerPoint and Word. A box's own fields (`bold`, `fontSize`, `color`, ...) are
the format of all its text; `SlideTextBox.runs` (`TextRun`: start/end offsets into the raw text, `[[ ]]` included) hold only
what differs from them, and `paragraphs` (`ParagraphFormat` per line: align, bullet or numbering, list level, line spacing)
override the box per line. Shift+Enter is a line break inside a paragraph (`LINE_BREAK`, U+000B, as PowerPoint stores it;
`lines` split on it too). Table cells have `cellRuns` and no line formats. The pure logic is `sermons/richText.ts` (runs,
lists, Change Case, sizes in points: a slide is 540pt tall, so pt = size × 5.4) and `sermons/textFormat.ts` (applying a
change to a range, a whole box or table cells). Boxes and cells are typed in `sermonWorkspace/RichTextEditable.tsx`: one
element per line and one span per run; the browser types letters itself, and the editor does Enter, joining lines, Tab
list levels, paste and its own undo (the browser's left a letter behind). It reports its selection to `editor.textSelection`.
Home → Font (`ribbon/FontGroup.tsx`) and Paragraph (`ribbon/ParagraphGroup.tsx`), used by both editors, and the Ctrl
keys (`runBoxShortcut`, including U, J and Space to clear) go through `editor.formatCharacters`/`toggleFormat`/
`formatParagraphs`/`alignText`/`changeTextCase`: the selected text; with the caret inside a word, that word; between words,
the next letters typed (`pendingStyle`); and with no text being typed in, the whole of every selected box (in a table, the
cells picked or typed in). With several slides picked in the slide list and nothing picked on the slide (`slidesTargeted`),
they go to all the text on every picked slide as one edit (`changeSelectedSlides`; plain lyrics become boxes at their drawn size, `plainFontSizeOf`). Formatting all of a box's text changes the box's own fields and drops runs that now match.
`editor.charFormat`/`paragraphFormat` are what the ribbon shows. Columns and Text Direction are box fields (`textFlowCss`).
There is no SmartArt.
The table on the canvas is `sermonWorkspace/SlideTableEditor.tsx`. A table can't be squeezed past its longest words
(`columnContentWidths`, `tableMinSize`), and rows grow to fit their words (`rowContentHeights`, `fitTableRows`, run by `SlideCanvas`).
In both editors, Insert → Bible Verses (`ribbon/BibleVersesMenu.tsx`, logic in `bible/versePicker.ts`) lists what
the typed reference matches (books, then chapters, then verses with a checkbox each); Copy (or Enter) puts the ticked
verses on the clipboard to paste on any slide. It adds no slides itself.
In both editors, Insert → Picture places a picture box (`SlideTextBox.image`, a `forSlide` background's id; `lookIdsOf` counts it
so cleanup and lineup and `.lumensermon` export keep it); backgrounds come only from the Background group. Insert → Video, pasting a
video, or dropping videos on the slide places a video box the same way (`insertVideo`/`dropOnSlide` in `useSlideImport`), with its
own `SlideTextBox.videoPlayback` set in the Playback tab while it's selected (`selectedVideoBox`). A placed video with an entrance
animation waits, paused at its start and without play bars, until its box appears, and stops when it leaves (`mediaScheduleOf` in
`sermons/slideAnimation.ts`, the `schedule` prop of `BackgroundVideo`); the audience screen then reports no videos (`videos: []`). Playback's Start (`VideoPlayback.autoStart`,
`startsAutomatically`) is When Clicked On by default for a placed video, which shows its first frame until someone presses Play
(`waitForPlay`), and Automatically by default for a slide's background video.
Media addresses come from `SlideImagesContext` (`presentation/slideImages.ts`, `SlideMedia`): `LumenApp` provides it from `allLooks`,
the output window from `imageUrls`. Placed videos play only under `SlideVideoContext` (the audience output and the browser's
full-screen show); everywhere else they show their still frame with a ▶ mark. A selected video on the canvas gets a play bar inside its bottom edge
(`sermonWorkspace/VideoBoxPlayer.tsx`: play/pause, seek, time, sound) that plays it in place. While presenting a slide with its own
video (behind it or placed on it), the live column shows the same bar (`presentation/VideoControlBar.tsx`, `LiveVideoControls.tsx`,
`hooks/useLiveVideo.ts`): commands go to every audience window over `output:video`, and the first one reports back over
`output:video-status` (checked in `electron/main/videoControl.js`); audience videos register in `presentation/audienceVideos.ts`
by id (the box's id, or `BACKGROUND_VIDEO_ID`), every bar is one video's own (`VideoCommand.videoId`; a report lists them all in
`VideoStatus.videos`), and one the operator paused isn't restarted by the looping watchdog. Moving the mouse over a video on an audience screen shows the same bar
inside that video's bottom edge for 2.5 s, each video's on its own, and a click elsewhere hides it (`presentation/AudienceVideoBar.tsx`,
`audienceVideoFrames`; PowerPoint's slide-show controls); an output window's own commands reach the
other output windows through the main process, and keys pressed on it still drive the show, not the bar.
`SlideTextBox.rotation` turns any box, by the rotate handle above the selected box in both editors.
Designed slides are always 16:9 (`SLIDE_ASPECT` in `presentation/stage.ts`): the editor canvas is 16:9, and on a screen of another shape
`SlideTextBoxes` draws the boxes in a centered 16:9 frame (`SLIDE_FRAME_STYLE`) while the background fills the screen. Plain lyrics and
verses follow the screen's width but never get taller than on a 16:9 screen of the same height (`stageFontSize`).
`Section.textBoxes` (drawn by `presentation/SlideTextBoxes.tsx`) replaces `lines` on screen; a box's text that doesn't fit shrinks
until it does, never past its own size (`presentation/useShrinkToFit.ts`, also on the box being typed in); `lines` still mirror the box
text (`linesFromTextBoxes`) for stage screens, search and phones. New slides come from `SLIDE_LAYOUTS` (empty boxes show
their `placeholder` in the editor only) dressed like PowerPoint's slide master (`sermons/slideMaster.ts`: the background and
scheme most slides share, not imported pages, and the title and body color and font of the largest boxes; the New Slide menu's
pictures show it); a plain slide becomes boxes when its text is first edited (`designFromPlain`).
`Section.animations` is a PowerPoint-style ordered list (entrance/emphasis/exit/blank, On Next/With/After previous,
by line/word/letter) built in the ribbon's Animations tab and the Animation Pane (the gallery changes the box's effect of the picked kind and adds one of a new kind, so an entrance and an exit sit together, and picking a tile that's already on removes that effect; Add Animation always adds); an effect picked while text is highlighted
in a box gets `SlideAnimation.range` (offsets like runs) and animates only those whole lines, else the words it touches
(`rangeTargets`), kept on the same words through edits by `shiftAnimationRanges`; `[[word]]` in a
box is a fill-in blank with its own entry. Slides without the list read the older per-box `animation`/`appearOnNext`
(`animationsOf`). Grow/Shrink, Spin, Transparency and Font Color keep their change, as in PowerPoint (`isLastingEffect`): `SlideAnimation.amount` is the size,
turn or transparency (`AMOUNT_OPTIONS`, `amountOf`; older Grow/Shrink stored grow/shrink as the direction) and `lasting` keeps it until the
slide ends (unset), the next Next, or rewinds it; `elementState` returns the kept `look` (the CSS `rotate`/`scale` properties, so other effects'
transforms add to them, and opacity) and `textColor`, and Previous shows them too. A picture or video box isn't re-mounted for an animation
(its CSS animations restart instead), so an emphasis never restarts its video.
`buildTimeline`/`boxStatesAt` in `sermons/slideAnimation.ts` turn it into Next steps; Next/Previous step
through them first (`state.reveal` in `go()`), and the audience output gets `revealStep` and `animations`.
The user's own sermon templates (`state.userSermonTemplates`, a persisted pref; `sermons/userSermonTemplates.ts`, `hooks/useSermonTemplates.ts`)
are whole slide decks saved by Save as Template on File and Design (`sermonWorkspace/useSaveSermonTemplate.tsx`). They show as My templates
(`MySermonTemplates.tsx`, built on `workspace/MyTemplatesSection.tsx`, which the song editor's `MyTemplates` uses too) above the built-in ones on
File → New and the Templates tab, first in Home's row, and in New Slide (`asSermonTemplate`, `findSermonTemplate`; their slides are copied with
new box ids). They share the `.lumentemplate` file with song templates (`sermonTemplates` in the file; `decodeLineupFile(file, "sermonTemplate")`),
and the cleanup counts the pages they show (`SavedSlides.sermonTemplates`).
In both kinds' My templates, templates named `<Name> · <Color>` with a Lumen tint name (gold, sapphire, ...) share one card with
color dots (`groupColorVariants` in `song/templateVariants.ts`, dots in `workspace/TintDots.tsx`, shared with the built-in song templates);
Rename renames every color and the menu offers Export All Colors and Delete All Colors. Previews show the design's name and a
strip of its colors (`workspace/ColorStrip.tsx`, also the built-in song preview's) and step by card, not by color.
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

### Lineups

New lineup (`startNewLineup`) creates an empty lineup named after the coming Sunday (`lineups/lineupNames.ts`) at once. On desktop and
tablet it opens the lineup builder (`lineups/LineupBuilder.tsx`, `state.lineupBuilderId`, not saved), which `LumenApp` shows in place
of the sidebar and slides while the Lineups tab is open: the library on the left (`LineupLibraryPane`: Songs, Sermons, Bible readings,
whose verses are picked like rows and added with `pickedScripture`, all when none are picked, and Items) and the numbered running order on the right. A click adds after the last picked row (the end with none), dragging places it.
Rows are picked like files (`lineups/useEntrySelection.ts`, shared with the sidebar): Shift+click or Shift+↑/↓ for a range, Ctrl+click for
one more, Ctrl+A for all; dragging a picked row moves them all, Alt+↑/↓ moves them one place and Delete removes them (pure edits in
`lineups/lineupEdits.ts`). An empty lineup can start from a copy of another (`copiedEntries`), with Undo. The builder edits a draft
(`state.lineupDraft`, memory only, `lineups/useLineupDraft.ts` with its own undo, the header's Undo/Redo and Ctrl+Z): only Save or Ctrl+S
writes it (`saveLineupDraft`, which reads the draft as it is when the save runs; Ctrl+S is a window listener), Discard drops it,
Done asks before dropping changes, Esc does nothing while there are some, and closing Lumen asks. New lineup asks to save another
lineup's unsaved draft first (`startNewLineup` in `useLumen`), and changes made to that lineup elsewhere (the sidebar, Add to Lineup)
also go into its draft (`draftFollowing` in `useLineupActions`), so saving the draft keeps them.
The sidebar's `LineupDetail` saves at once (it's used during the service) and picks rows the same way, with Remove for the picked rows.
The song and sermon libraries (builder and sidebar) pick the same way too; + or dragging a picked one adds them all, in order
(`insertEntries`, `addSongsToLineup`), and `lineups/PickedBar.tsx` is the shared "N picked" bar.
The builder's + New song / + New sermon (and + New song “…” when a search finds nothing, which fills in the name) leave for the normal editor
(`state.builderReturn`, memory only, logic in `lineups/builderReturn.ts`), with a ← Back to “<lineup>” bar above it (`BuilderReturnBar`). Saving the song, or
picking or importing the sermon, puts it into the draft once as one undo step, where the builder was adding (`addMadeToLineup`); coming back picks its row.
Leaving another way before it's made drops the trip (`tripIsOver`), so later songs aren't added.
Right-clicking a row in the sidebar's `LineupDetail` or the builder opens one shared menu (`lineups/lineupEntryMenu.ts`), for every picked row when it's picked:
Duplicate (with its slide backgrounds), Move up/down, Add heading above, Remove; the sidebar adds Present from here / Go live and Edit or Rename.
A lineup has a service date (`Lineup.date`, SQLite column `service_date`; new ones get the coming Sunday, and a name that was the old
date's follows a new one, `withDate`); the library marks each song "used 2 weeks ago" from the other lineups' past dates
(`lastUsedDates`, `usedAgoLabel` in `lineups/lineupNames.ts`), amber within `RECENT_USE_DAYS`. The sidebar's `LineupDetail` stays the place to preview and play entries, with Edit in builder; phones
get only that, and only they keep its + Add item menu (Standby, Scripture). Section headings ("Worship") are their own entries (`LineupEntry.heading`, songId `heading:<id>`, `isLineupHeading`)
with no slides, so `findSong` finds nothing and Next passes over them; phones, counts and the stage's Next skip them, and lineup
files carry them.

### Layout panels & resizing

`Sidebar`, the Previous/Next preview column (in `MainPanel`), and the slides strip (`SlidesStrip`)
are independently resizable (drag handles via `ResizeHandle.tsx`) and independently
show/hideable from Settings (`state.layoutVisibility`, toggled via `toggleLayoutPanel`). Sizes live
in `state.layoutSizes` and persist through the same `prefs` mechanism described above.

## Conventions

- Square corners everywhere: no `rounded-*` classes or `border-radius` on boxes, buttons, inputs, menus, cards or
  screen pictures, in the app and in the phone and stage pages. Only true circles stay round (`rounded-full` /
  `50%` on status dots, switch knobs, round handles, swatches and round icon buttons).

- The app's keyboard shortcuts (`useKeyboardShortcuts`, `useSermonShortcuts`, the lineup builder's Ctrl+S) do nothing while a dialog or
  menu is open (`ui/overlayOpen.ts`), except keys replayed from an output or stage window. Give a new dialog `role="dialog"` (or
  `alertdialog`) and `aria-modal="true"`, a menu `role="menu"`, and any other popover `data-key-overlay`.

- Color pickers use `ui/ColorInput.tsx`, never a bare `<input type="color">`: the native picker fires on every step of a
  drag, and ColorInput passes the color on at most every 120 ms. `useUndoRedoHistory` makes changes to the same keys less than
  800 ms apart one undo step.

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
