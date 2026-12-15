# PLAN — End-to-end edge-case hunt in the Electron app

## Task as understood

Run the real Electron app and exercise the whole system by driving it (clicks, keys, files, windows, the phone
server), not by reading code, to find edge cases in every feature area, not only Sermons. The output is a list of
findings with steps to reproduce. No product code is changed in this task; fixing comes after you pick what to fix.

## What was checked first

- `npm run electron:dev` is already running on this machine (Next dev server on port 3000, Electron using
  `%APPDATA%\live-worship`). The agents must not stop it or use its data.
- Unpackaged Electron always loads `http://localhost:3000` (`electron/main/staticServer.js`), so test instances load
  the current source from that same dev server.
- A shared launcher (`scratchpad/uitest/e2e/harness.mjs`) starts Electron through Playwright with
  `--user-data-dir` pointing at a throwaway folder per run. Smoke-tested: the app starts, `electronAPI` is present,
  and the data folder used is the throwaway one.
- There is no single-instance lock, and the phone server moves to the next free port from 4848, so several test
  instances can run side by side.

## Sub-agents used and why

| # | Agent | Area | Why this agent (from its `.claude/agents/<name>.md`) |
|---|-------|------|------|
| 1 | `electron-pro` | Presenting: audience output windows, stage windows, keys sent back from full-screen windows, what the output shows for songs, Bible, and sermons (pictures, tables, shapes, animations, video) | "building Electron desktop applications that require native OS integration" — windows, displays, IPC and preload are its area |
| 2 | `electron-pro` | Data: SQLite persistence across restarts, uploaded backgrounds over `lumen-media://`, lineup and sermon export/import, Bible import, startup cleanup | Same purpose line; this half is the main-process storage and file side |
| 3 | `react-specialist` | Operator window flows: Songs, Bible, Lineups, Media, search, settings, layout panels, undo/redo, the song and sermon editors, switching tabs mid-edit | "solving complex state management and architectural challenges within React codebases" — the whole UI runs on one state hook (`useLumen`), and these edge cases are state edge cases |
| 4 | `penetration-tester` | Phone remote and stage-screen HTTP server: pairing, tokens, permissions, command and query endpoints, Server-Sent Events, pause, screen-control queue, what is reachable from the network | "conduct authorized security penetration tests to identify real vulnerabilities through active exploitation and validation" — this is the only part of Lumen that listens on the network (`0.0.0.0`) |

Not used: `nextjs-developer` (nothing here is about building or routing a Next app), `typescript-pro` (no
type-system work), `performance-engineer` (the task is correctness edge cases, not speed).

## Order and dependencies

1. Orchestrator: build and smoke-test the shared launcher. **Done.**
2. Agents 1–4 run **in parallel**. Each uses its own data folders, so they don't affect each other.
3. Orchestrator: read the four reports, remove duplicates, re-check anything that looks like a test-script mistake
   or a dev-mode-only effect, and write the combined findings below.

## Expected from each agent

A report with: the flows it actually ran; each finding with severity, exact steps, expected and actual result, and
the script or screenshot that shows it; and anything it could not test, with the reason. Scripts and screenshots
stay in the scratchpad. No changes to files in this repository.

## Outcomes

All four agents ran on 2026-12-14 against isolated copies of the app (Electron loading the Next dev server). None
changed a file in this repository, none left a process running, and the developer's own running copy was not touched.
The orchestrator read the code behind each finding marked "confirmed in code" below.

### What each agent did

| Agent | Checks run | Findings | Deviations |
|---|---|---|---|
| `electron-pro` — presenting | About 30 flows: Present/Stop, keys from the output window, Bible, sermon objects, animations, video, Screens tab, stage window | 1 medium, 5 low | One monitor only, so nothing multi-monitor was tested. Did not test changing the transition while presenting. |
| `electron-pro` — data | About 35 flows across 31 scripts: restart persistence, export/import, Bible import, cleanup, damaged data folder | 1 high, 4 medium, 8 low | Did not open the real output window; did not test the transition preference. |
| `react-specialist` — operator window | About 60 scripted checks | 6 medium, 10 low | No drag-and-drop tests; few Bible checks, because the test translation has one chapter. |
| `penetration-tester` — phone and stage server | 67 checks | 2 medium, 7 low | Could not test the packaged app's own static server or a real phone on Wi-Fi. |

### Worked as intended (new this branch, first run in Electron)

- Sermon objects on the audience output: text box, shape, table with cell text, picture (also after restart, through
  `lumen-media://`), rotated box, Align Top / Middle / Bottom.
- Animations step with Next and Previous; video plays, loops, and keeps playing when the output is not focused.
- Keys pressed in the output window move slides; Esc ends the show; closing either window cleans up the other.
- Songs, lineups, sermons, per-song designs and preferences survive a restart; lineup and `.lumensermon` export and
  import carry their pictures and videos; broken files get a clear message.
- Unused slide pictures are swept at startup, and undo of a picture delete keeps the picture.
- Phone remote: nothing answers without a valid pairing or stage key, no file outside the page folders can be read,
  permissions matched in every combination tried, chords and notes never reach a phone, and HTML in titles or lyrics
  shows as plain text.

### Findings

**High**

1. A damaged `lumen.db` stops the app from opening, with no window. `createDb` in `electron/main/index.js:60` has no
   error handling (confirmed in code). What the user sees on screen is unconfirmed. A zero-byte file starts as an
   empty library.

**Medium — can reach the audience screen during a service**

2. Deleting the live song or sermon puts the first built-in song on the audience screen and keeps it live.
   `hooks/useSongActions.ts:46`, `hooks/useSermonActions.ts:72` (confirmed in code; found by two agents).
3. The first Bible import jumps the live song back to slide 1 and clears Black / Blank.
   `hooks/useBibleImport.ts:63-65` (confirmed in code; not run while presenting).
4. Deleting a song that a lineup uses breaks Next / Previous in that lineup: Next lands on the deleted entry, shows
   "END OF SET", and the songs after it can't be reached. `deleteSong` leaves the lineup entries;
   `song/navigation.ts` `resolveAdjacentSetSong` returns null for the missing song.
5. Deleting the live sermon slide blanks the audience ("END OF SERMON") with no warning.
6. A paused phone can lift its own pause: log out, claim again, send commands. `electron/main/remoteServer.js:472`
   clears `paused` on logout (confirmed in code).
7. One viewer over the stream limit (a 7th page on a stage link, a 4th tab on a phone link) makes the pages
   disconnect each other in a loop. `remoteServer.js:330`, `stageScreens.js:144` close the oldest stream without an
   `ended` event (confirmed in code).
8. Uploaded background files missing from disk show a broken-image icon, including on Live Output, instead of the
   default background.

**Medium — operator side**

9. The Bold, Sunrise and Gold themes are unreadable in slide cards, thumbnails and the live preview: the outline is a
   fixed pixel width (`data.ts:26`) on text that scales down (confirmed in code). Full-size output not checked.
10. A themed song's text-box slides show the wrong font in operator previews. `presentation/SlideStage.tsx:48` omits
    the font class that `OutputWindowApp.tsx:66` passes (confirmed in code), so the audience output is likely right.
11. Unsaved work is lost without a prompt in three places: edits made in the last 400 ms before closing the app
    (sermon text and preferences; no flush on close), closing the app with the song editor open, and Cancel in the
    song editor (`songWorkspace/SongWorkspace.tsx:104`, confirmed in code).
12. Global search results can't be chosen with the keyboard; `modals/GlobalSearchModal.tsx` has no key handling
    (confirmed in code). Sermons and verse text are not searched.

**Low**

- Phone server: an object as the command name is never answered and raises an unhandled rejection
  (`remoteAccess.js:128`, confirmed in code); a queued Up next item still plays after its sender lost the permission;
  every stage screen receives chords and notes whatever its layout shows; a Bible-only phone can read other versions
  (`remoteAccess.js:135`, confirmed in code); a second take-over request silently replaces the first; a stage page
  with a dead key says "Can't reach Lumen" and retries forever; keys travel in the event-stream URL; no Origin, Host
  or Content-Type check.
- Presenting: Present with an empty lineup open shows the previously loaded song; Present is refused when only a
  stage screen is assigned on a one-monitor machine; a console error when Stop is clicked while the output is still
  opening.
- Songs and Bible: the Bible reference box and the Songs search share one value (`state.query`, confirmed in code);
  the Bible tab shows the last song's slides until a chapter is picked; removing the translation in use asks nothing
  and leaves a blank slide; the last passage is not reopened after restart.
- Data left behind: a deleted song keeps its override rows and favorite; a deleted lineup stays in the running set;
  closing during an import leaves backgrounds with no lineup.
- Media: a corrupt image upload fails silently with an uncaught error (`media/backgroundMedia.ts:128`); the same file
  uploaded twice is stored twice; deleting a background in use gives no warning.
- Editors: an empty text box adds a blank line to the slide's lines (stage screens, search, phones); empty
  placeholders are invisible in the light theme; Ctrl+A then Delete in the slide list does nothing; a 500-line song
  with no blank lines is one clipped slide; a 300-character title overflows the header.
- Keyboard and tablet: the Create lineup drawer ignores Esc and Tab; the tablet drawer's "+ New sermon" does nothing;
  leaving the tour midway leaves the empty song editor open.

**Unconfirmed (seen once)**: undo after deleting a background did not bring it back; Ctrl+Z while typing in a sermon
box left one character; the Bible chapter list showed "1" for a book whose only chapter is 3.

### Fixed afterwards (2026-12-14, at the user's request)

Findings 1 to 8 are fixed and each was re-run in Electron with the script that first showed it:

1. A damaged `lumen.db` is renamed to `lumen.db.damaged-<time>`, an empty one is started and the operator is told
   (`electron/db/openDatabase.js`).
2. Deleting the song or sermon on screen leaves nothing showing until Next is pressed.
3. The first Bible import no longer moves a song's live slide or clears Black / Blank.
4. Next and Previous in a lineup pass over an entry whose song was deleted; lineup counts match what is listed.
5. A sermon on screen follows its slide through edits; deleting that slide shows the one that followed it.
6. A paused phone's logout is refused, so it can't unlock itself.
7. A page pushed out by the stream limit is told why and stops reconnecting; the stage limit is now 24.
8. A background or picture whose file is missing shows plain black or the "Picture missing" placeholder.

Findings 9 to 12, the low ones and the unconfirmed ones were worked through the same day:

9. Lyric outlines are sized in em and drawn behind the letters, so the Bold, Sunrise and Gold themes read in slide
   cards and previews (checked on a Bold song).
10. Operator previews pass the song's font to text-box slides.
11. Edits and preferences changed just before closing are saved (the database now closes after the windows do);
    closing the app or pressing Cancel with an unsaved song asks first.
12. Global search results can be chosen with the arrow keys and Enter, and sermons and Bible verses are searched.

Low findings fixed:

- Phone server: a command name that isn't a known string is refused at once; requests must be JSON; an Up next item
  goes when its sender loses the permission; a stage screen is sent chords, notes, song details and the message only
  if its layout shows them; a Bible phone without the version permission can't read another version; a second
  take-over request gets "busy" for 30 seconds instead of replacing the first; a stage page with a dead link says so
  and stops retrying.
- Presenting: no console error when Stop is clicked while the output is still opening.
- Songs and Bible: switching between Songs and Bible clears the shared search box; removing a translation asks first
  and, when it was the one in use, switches to another (or back to Songs when none is left); the chapter list shows
  the book's real chapter numbers.
- Data: deleting a song also deletes its override rows and favorite; deleting the active lineup clears the running
  set; a close during an import waits for the import to finish.
- Media: a file that can't be opened says so; the same file name again asks first; the delete prompt says when a
  background is in use and that it can't be undone.
- Editors: empty placeholders take the slide's text color (visible on the white slide); a slide with more than 12
  lines gets a notice in the lyrics box; a long title no longer pushes the slide count off the header.
- Keyboard and tablet: the Create lineup drawer starts with focus in the name field and closes on Esc while nothing
  has been changed; the tablet drawer's "+ New sermon" opens the New sermon dialog; Esc ends the tour, and leaving
  the tour closes the song editor it opened.

Checked and left as they are:

- An empty text box adding a blank line: not real. The test read the drawn empty box, not the saved lines, which
  already skip empty boxes (a unit test now covers it).
- Ctrl+Z while typing in a box leaving one character: this is the browser's own typing undo, which works in steps;
  a second Ctrl+Z clears the rest.
- Ctrl+A then Delete in the slide list: a sermon keeps at least one slide on purpose (the menu's Delete is greyed out).
- Undo after deleting a background: backgrounds are not part of undo; the delete prompt now says so.
- Present with an empty lineup open showing the loaded song; Present refused with only a stage screen on one
  monitor; the Bible tab showing the last song until a chapter is picked; the last passage not reopened after a
  restart; a fresh install starting on slide 3; keys in the event-stream URL (EventSource can't send headers) and no
  Origin or Host check (the key and token are the protection, commands must now be JSON, and a Host check would
  break access by computer name).

Re-run in Electron after these fixes: the verse picker (30 of 30), operator spot-checks (27, all passing bar two
test-script slips that were re-run), the tablet drawer (3 of 3), the phone and stage server (22 of 22), close right
after typing, close right after changing a preference, and close right after starting an import.

### Not tested

- Anything needing a second monitor: several audience windows, stage screens on their own monitor, unplugging a display.
- The packaged build (`out/` served by `staticServer.js`); every run used the dev server.
- A real phone over Wi-Fi and Windows Firewall behaviour.
- Drag-and-drop (lineup reorder, dragging songs or sermons into a lineup), Bible flows that need several chapters or
  translations, the transition setting, output audio.

Scripts, screenshots and captures are in the session scratchpad under `uitest\e2e\` (`windows`, `data`, `operator`,
`remote`); the scratchpad is temporary.
