"use client";

import { useRef, useState } from "react";
import { cx } from "../cx";
import { getElectronRemote } from "../electron-bridges/electronRemote";
import { getElectronStage } from "../electron-bridges/electronStage";
import {
  createOverlayScreen, createSlideSourceScreen, createStageScreen, isObsSource, isOverlay, MAX_STAGE_SCREENS, STAGE_PRESETS, type StageScreen,
} from "../stage/stageLayout";
import type { UseLumen } from "../useLumen";
import { displayName, displaySize } from "./displayNames";
import { audienceDisplayName, audienceStatus, displayUses, overlayStatus, stageStatus, type ScreenStatus } from "./screenStatus";
import { ContextMenu, menuPositionOf, type MenuEntry, type MenuPosition } from "../sermonWorkspace/ContextMenu";
import { confirmDeleteScreen, renameScreen } from "./screenActions";
import { StageCountdown } from "./StageCountdown";
import { TeamMessage } from "./TeamMessage";

const SECTION_TITLE_CLASS = "text-[11px] font-semibold tracking-[.08em] uppercase text-faint";

function StatusDot({ live }: { live: boolean }) {
  return <span className={cx("w-1.75 h-1.75 rounded-full flex-none", live ? "bg-ok" : "bg-border2")} />;
}

// A row's name as a text box: Enter or leaving it saves, Escape cancels (null).
function RenameField({ name, onDone }: { name: string; onDone: (name: string | null) => void }) {
  const [draft, setDraft] = useState(name);
  // Only the first of Enter, Escape or leaving the box counts.
  const doneRef = useRef(false);
  const finish = (value: string | null) => {
    if (doneRef.current) return;
    doneRef.current = true;
    onDone(value);
  };
  return (
    <input
      autoFocus
      value={draft}
      onFocus={(focusEvent) => focusEvent.target.select()}
      onChange={(changeEvent) => setDraft(changeEvent.target.value.slice(0, 40))}
      onBlur={() => finish(draft)}
      onKeyDown={(keyEvent) => {
        keyEvent.stopPropagation();
        if (keyEvent.key === "Enter") finish(draft);
        if (keyEvent.key === "Escape") finish(null);
      }}
      aria-label="Screen name"
      className="flex-1 min-w-0 h-7 px-2 rounded-1.5 border border-border bg-panel text-[13px] font-medium outline-none focus:border-accent"
    />
  );
}

function ScreenRow({
  name, kind, status, selected, onSelect, onMenu, renaming = false, onRename,
}: {
  name: string; kind: string; status: ScreenStatus; selected: boolean; onSelect: () => void;
  onMenu?: (position: MenuPosition) => void;
  // While renaming, the name is a text box; onRename gets the new name, or null when cancelled.
  renaming?: boolean; onRename?: (name: string | null) => void;
}) {
  if (renaming) {
    return (
      <div className="w-full flex items-center gap-2.5 p-[5px_10px] rounded-2.25 border border-accent bg-accent-soft">
        <StatusDot live={status.live} />
        <RenameField name={name} onDone={(value) => onRename?.(value)} />
      </div>
    );
  }
  return (
    <button
      onClick={onSelect}
      onContextMenu={onMenu ? (mouseEvent) => {
        mouseEvent.preventDefault();
        onMenu(menuPositionOf(mouseEvent));
      } : undefined}
      aria-current={selected ? "true" : undefined}
      className={cx(
        "w-full flex items-center gap-2.5 p-[7px_10px] rounded-2.25 border text-left cursor-pointer transition-colors",
        selected ? "border-accent bg-accent-soft" : "border-transparent bg-transparent hover:bg-panel2"
      )}
    >
      <StatusDot live={status.live} />
      <span className="flex-1 min-w-0">
        <span className="block text-[13px] font-medium truncate">{name}</span>
        <span className="block text-[11.5px] text-muted truncate">{kind} · {status.text}</span>
      </span>
    </button>
  );
}

// Screens tab sidebar: every screen with its status, the connected displays, Wi-Fi sharing and the team message.
export function ScreensSidebar({ lumen }: { lumen: UseLumen }) {
  const { state, patch, outputStatus, remoteStatus, stageWindows } = lumen;
  const electronRemote = getElectronRemote();
  const view = state.screensView;
  const select = (screensView: string) => patch({ screensView });

  const uniqueName = (name: string) => name + (state.stageScreens.some((entry) => entry.name === name) ? " " + (state.stageScreens.length + 1) : "");
  const addCreated = (created: StageScreen) => patch((previousState) => ({ stageScreens: [...previousState.stageScreens, created], screensView: created.id }));
  const addScreen = (presetId: string) => {
    const preset = STAGE_PRESETS.find((entry) => entry.id === presetId);
    const name = preset?.id === "confidence" ? "Confidence monitor" : preset?.id === "lyrics" ? "Lyrics monitor" : "Worship team";
    addCreated(createStageScreen(uniqueName(name), presetId));
  };
  const addOverlay = () => addCreated(createOverlayScreen(uniqueName("Livestream")));
  const addSlideSource = () => addCreated(createSlideSourceScreen(uniqueName("Livestream slide")));

  // The right-clicked row ("audience" or a screen id), and the row being renamed.
  const [menu, setMenu] = useState<{ rowId: string; position: MenuPosition } | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const menuScreen = menu ? state.stageScreens.find((screen) => screen.id === menu.rowId) : undefined;
  const menuEntries: MenuEntry[] = !menu ? [] : [
    { label: "Edit", onSelect: () => select(menu.rowId) },
    { label: "Rename…", onSelect: () => setRenamingId(menu.rowId) },
    ...(menuScreen ? ["separator" as const, { label: "Delete…", danger: true, onSelect: () => confirmDeleteScreen(lumen, menuScreen) }] : []),
  ];
  const finishRename = (rowId: string, name: string | null) => {
    setRenamingId(null);
    if (name === null) return;
    if (rowId === "audience") patch({ audienceName: name.trim().slice(0, 40) });
    else renameScreen(lumen, rowId, name);
  };

  const uses = displayUses(
    outputStatus.displays, outputStatus, stageWindows,
    Object.fromEntries(state.stageScreens.map((screen) => [screen.id, screen.name])),
    audienceDisplayName(state.audienceName),
  );

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-[12px_14px] flex flex-col gap-6">
      <section aria-label="Screens" className="flex flex-col gap-1">
        <div className={cx(SECTION_TITLE_CLASS, "pb-1")}>Screens</div>
        <button
          onClick={() => select("overview")}
          aria-current={view === "overview" ? "true" : undefined}
          className={cx(
            "h-9 px-3 rounded-2.25 border text-[13px] text-left cursor-pointer transition-colors",
            view === "overview" ? "border-accent bg-accent-soft font-semibold" : "border-transparent bg-transparent text-muted hover:text-text hover:bg-panel2"
          )}
        >
          All screens
        </button>
        <ScreenRow
          name={audienceDisplayName(state.audienceName)}
          kind="Congregation"
          status={audienceStatus(outputStatus, state.outputEnabled, state.outputDisplayIds)}
          selected={view === "audience"}
          onSelect={() => select("audience")}
          onMenu={(position) => setMenu({ rowId: "audience", position })}
          renaming={renamingId === "audience"}
          onRename={(name) => finishRename("audience", name)}
        />
        {state.stageScreens.map((screen) => (
          <ScreenRow
            key={screen.id}
            name={screen.name}
            kind={isOverlay(screen) ? "Livestream" : isObsSource(screen) ? "Livestream slide" : "Stage"}
            status={isObsSource(screen)
              ? overlayStatus(screen.id, remoteStatus.stageScreens, screen.blanked)
              : stageStatus(screen.id, stageWindows, remoteStatus.stageScreens, outputStatus.displays, screen.blanked)}
            selected={view === screen.id}
            onSelect={() => select(screen.id)}
            onMenu={(position) => setMenu({ rowId: screen.id, position })}
            renaming={renamingId === screen.id}
            onRename={(name) => finishRename(screen.id, name)}
          />
        ))}
        {menu && (
          <ContextMenu
            position={menu.position}
            entries={menuEntries}
            label={"Actions for " + (menuScreen?.name ?? audienceDisplayName(state.audienceName))}
            onClose={() => setMenu(null)}
          />
        )}
        {state.stageScreens.length < MAX_STAGE_SCREENS && (
          <div className="flex flex-col gap-1 pt-1">
            {STAGE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                onClick={() => addScreen(preset.id)}
                title={preset.description}
                className="h-8 px-3 rounded-2 border border-dashed border-border2 bg-transparent text-[12px] text-muted text-left cursor-pointer hover:text-text hover:border-accent"
              >
                + Stage screen: {preset.label}
              </button>
            ))}
            <button
              onClick={addOverlay}
              title="Lyrics and Bible verses on a see-through background, for OBS"
              className="h-8 px-3 rounded-2 border border-dashed border-border2 bg-transparent text-[12px] text-muted text-left cursor-pointer hover:text-text hover:border-accent"
            >
              + Livestream overlay (OBS)
            </button>
            <button
              onClick={addSlideSource}
              title="The whole sermon slide, as the projector shows it, for OBS to place beside the camera"
              className="h-8 px-3 rounded-2 border border-dashed border-border2 bg-transparent text-[12px] text-muted text-left cursor-pointer hover:text-text hover:border-accent"
            >
              + Livestream full slide (OBS)
            </button>
          </div>
        )}
        <div className="flex flex-col gap-2 pt-3">
          <div className="text-[12px] font-medium text-muted px-1">Message to the team</div>
          <TeamMessage message={state.stageMessage} onShow={(message) => patch({ stageMessage: message.trim() })} />
        </div>
        <div className="flex flex-col gap-2 pt-3">
          <div className="text-[12px] font-medium text-muted px-1">Countdown</div>
          <StageCountdown
            timer={state.stageTimer}
            patch={patch}
            hasCountdownPiece={state.stageScreens.some((screen) => screen.elements.some((element) => element.kind === "timer"))}
          />
        </div>
      </section>

      <section aria-label="Monitors" className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between pb-0.5">
          <div className={SECTION_TITLE_CLASS}>Monitors</div>
          <button
            onClick={() => getElectronStage()?.identifyDisplays().catch(() => {})}
            title="Show each display's number on it for a few seconds"
            className="h-6.5 px-2 rounded-1.5 border border-border bg-panel2 text-[11.5px] text-muted cursor-pointer hover:text-text"
          >
            Identify
          </button>
        </div>
        {outputStatus.displays.map((display) => (
          <div key={display.id} className="flex items-center gap-2 p-[6px_10px] rounded-2 bg-panel2 border border-border">
            <span className="w-6 h-6 flex-none rounded-1.5 bg-raise flex items-center justify-center text-[11px] font-semibold">
              {outputStatus.displays.indexOf(display) + 1}
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-[12.5px] truncate">
                {displayName(outputStatus.displays, display.id)} <span className="text-faint font-mono text-[10.5px]">{displaySize(display)}</span>
              </span>
              <span className="block text-[11px] text-muted truncate">{uses[display.id]?.join(", ") || "Not used"}</span>
            </span>
          </div>
        ))}
        {outputStatus.displays.length <= 1 && (
          <div className="text-[11.5px] text-faint leading-normal px-1">
            Only this screen is connected. Plug in a TV or projector to show screens on it full screen.
          </div>
        )}
        {electronRemote && (
          <div className="mt-1.5 flex items-center gap-2.5 p-[9px_10px] rounded-2.25 border border-border bg-panel2">
            <span className="flex-1 min-w-0">
              <span className="block text-[12.5px] font-medium">Wi-Fi sharing</span>
              <span className="block text-[11px] text-muted">Phone remotes, and stage screens on other devices</span>
            </span>
            <button
              onClick={() => (remoteStatus.running ? electronRemote.stop() : electronRemote.start()).catch(() => {})}
              role="switch"
              aria-checked={remoteStatus.running}
              aria-label="Wi-Fi sharing"
              title={remoteStatus.running ? "Stop sharing: phones and other devices disconnect. Screens on this computer stay on." : "Share over Wi-Fi"}
              className={cx("w-10 h-6 flex-none rounded-5 border-none cursor-pointer p-0.75 flex", remoteStatus.running ? "justify-end bg-accent" : "justify-start bg-border2")}
            >
              <span className="w-4.5 h-4.5 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,.3)]" />
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
