"use client";

import { useState } from "react";
import { cx } from "../cx";
import { getElectronRemote } from "../electron-bridges/electronRemote";
import { getElectronStage } from "../electron-bridges/electronStage";
import { StageDesigner } from "../stage/StageDesigner";
import { STAGE_PRESETS, type StageScreen } from "../stage/stageLayout";
import { TrashIcon } from "../ui/icons";
import type { UseLumen } from "../useLumen";
import type { DisplayInfo } from "../electron-bridges/electronDisplay";
import { displayName, displaySize, displayTileLabel, LAPTOP_COVER_WARNING, LAPTOP_TILE_TAG } from "./displayNames";
import { AudiencePreview, StagePreview } from "./ScreenPreviews";
import { AutoPositionCheckbox, FramingPreview } from "./BackgroundFramingEditor";
import { audienceChoicesOf, audienceDisplayIdsOf } from "./presentPlan";
import { audienceDisplayName, audienceStatus, DEFAULT_AUDIENCE_NAME, monitorListText, stageStatus, type ScreenStatus } from "./screenStatus";

const BUTTON_CLASS =
  "h-8 px-3 rounded-2 border border-border bg-panel2 text-[12.5px] text-muted cursor-pointer transition-colors hover:text-text disabled:opacity-40 disabled:cursor-default";
const PRIMARY_BUTTON_CLASS =
  "h-8 px-3.5 rounded-2 border-none bg-accent text-white text-[12.5px] font-semibold cursor-pointer hover:brightness-110 disabled:opacity-40 disabled:cursor-default";
const STOP_BUTTON_CLASS =
  "h-8 px-3 rounded-2 border border-danger bg-transparent text-danger text-[12.5px] font-semibold cursor-pointer hover:bg-danger hover:text-white";
const SECTION_TITLE_CLASS = "text-[11px] font-semibold tracking-[.08em] uppercase text-faint";

// A display id a stage screen shows on, full screen.
type StageTarget = number;

function errorText(caught: unknown) {
  return caught instanceof Error ? caught.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, "") : "Something went wrong.";
}

function StatusChip({ status }: { status: ScreenStatus }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 text-[11.5px] min-w-0", status.live ? "text-ok" : "text-muted")}>
      <span className={cx("w-1.75 h-1.75 rounded-full flex-none", status.live ? "bg-ok" : "bg-border2")} />
      <span className="truncate">{status.text}</span>
    </span>
  );
}

function Toggle({ on, onToggle, label, disabled }: { on: boolean; onToggle: () => void; label: string; disabled?: boolean }) {
  return (
    <button
      onClick={onToggle}
      disabled={disabled}
      role="switch"
      aria-checked={on}
      aria-label={label}
      className={cx(
        "w-11 h-6.5 flex-none rounded-5 border-none cursor-pointer p-0.75 flex disabled:opacity-40 disabled:cursor-default",
        on ? "justify-end bg-accent" : "justify-start bg-border2"
      )}
    >
      <span className="w-5 h-5 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,.3)]" />
    </button>
  );
}

// Open/move/close stage screens on this computer; errors show at the top of the Screens area.
function useStageActions(lumen: UseLumen) {
  const { state, patch } = lumen;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  };

  const show = (screen: StageScreen, target: StageTarget) => run(async () => {
    const electronStage = getElectronStage();
    if (!electronStage) return;
    await electronStage.setScreens(state.stageScreens);
    await electronStage.openWindow(screen.id, screen.name, target);
    patch((previousState) => ({
      stageScreens: previousState.stageScreens.map((entry) => (
        entry.id === screen.id ? { ...entry, displayId: target } : entry
      )),
    }));
  });

  const stop = (screen: StageScreen) => run(async () => { await getElectronStage()?.closeWindow(screen.id); });

  // Saves where a screen goes; one already showing moves there, or closes when set to None.
  const setTarget = (screen: StageScreen, target: StageTarget | undefined, isOpen: boolean) => {
    if (isOpen && target !== undefined) return show(screen, target);
    if (isOpen) stop(screen);
    patch((previousState) => ({
      stageScreens: previousState.stageScreens.map((entry) => (
        entry.id === screen.id ? { ...entry, displayId: target } : entry
      )),
    }));
  };

  return { error, setError, busy, show, setTarget, stop };
}

// Displays a stage screen can be set to, marking the audience's monitor and ones set for other stage screens.
function stageTargets(lumen: UseLumen, screenId: string) {
  const { outputStatus, state } = lumen;
  const audienceDisplayIds = audienceDisplayIdsOf(state.outputDisplayIds, outputStatus);
  return outputStatus.displays.map((display) => {
    const otherStage = state.stageScreens.find((screen) => screen.id !== screenId && screen.displayId === display.id);
    const usedBy = audienceDisplayIds.includes(display.id) ? "audience" : otherStage ? otherStage.name : null;
    return { display, usedBy };
  });
}

// The monitor a stage screen is set to; undefined for None, including older window settings.
function assignedTarget(screen: StageScreen): StageTarget | undefined {
  return screen.displayId ?? undefined;
}

type TileTone = "free" | "busy" | "warn";

// A monitor drawn as a small screen, with its name and who is on it.
function MonitorTile({
  number, label, tag, tone, selected, disabled, icon, onPick,
}: {
  number?: number; label: string; tag?: string; tone: TileTone; selected: boolean; disabled?: boolean; icon?: "none"; onPick: () => void;
}) {
  return (
    <button
      onClick={onPick}
      disabled={disabled}
      aria-pressed={selected}
      aria-label={label + (tag ? ", " + tag : "") + (selected ? ", selected" : "")}
      className={cx(
        "group flex flex-col items-center gap-1.5 w-34 p-2 rounded-xl border-2 bg-transparent cursor-pointer disabled:cursor-not-allowed disabled:opacity-50",
        selected ? "border-accent bg-accent-soft" : "border-transparent enabled:hover:bg-raise"
      )}
    >
      <span
        className={cx(
          "relative w-full aspect-video rounded-1.5 border-2 flex items-center justify-center",
          selected ? "border-accent bg-accent/15" : "border-border2 bg-panel"
        )}
      >
        {icon === "none" ? (
          <span className={cx("text-[22px] font-bold leading-none", selected ? "text-accent" : "text-muted")}>⊘</span>

        ) : (
          <span className={cx("text-[22px] font-bold", selected ? "text-accent" : "text-muted")}>{number}</span>
        )}
        {selected && (
          <span className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-accent text-white text-[11px] font-bold flex items-center justify-center">✓</span>
        )}
      </span>
      <span className="w-full text-center text-[12.5px] font-semibold truncate text-text">{label}</span>
      <span className={cx("w-full text-center text-[11px] leading-tight", tone === "warn" ? "text-warn" : tone === "busy" ? "text-faint" : "text-muted")}>
        {tag}
      </span>
    </button>
  );
}

// What a monitor tile says about who is using it.
function tileTag(lumen: UseLumen, display: DisplayInfo, usedBy: string | null): { tag: string; tone: TileTone } {
  if (usedBy === "audience") return { tag: audienceDisplayName(lumen.state.audienceName) + " is here", tone: "busy" };
  if (usedBy) return { tag: usedBy + " is here", tone: "warn" };
  if (display.isPrimary) return { tag: LAPTOP_TILE_TAG, tone: "free" };
  return { tag: "Free · " + displaySize(display), tone: "free" };
}

type Summary = { text: string; tone: "live" | "ready" | "idle" | "warn" };

// One sentence that says what will happen to this screen.
function placementSummary(lumen: UseLumen, screen: StageScreen, target: StageTarget | undefined, isOpen: boolean, sharedWith: string | null): Summary {
  const { displays } = lumen.outputStatus;
  const where = displayName(displays, target);
  if (isOpen) return { text: "Live now on " + where + ".", tone: "live" };
  if (target === undefined) return { text: "Not connected. Present won't open it. Pick a monitor to use it.", tone: "idle" };
  const display = displays.find((entry) => entry.id === target);
  if (!display) return { text: "That monitor isn't plugged in. Plug it in or pick another one.", tone: "warn" };
  if (sharedWith) return { text: sharedWith + " is also set to " + where + ". Present opens only one of them.", tone: "warn" };
  if (screen.withPresent === false) return { text: "Set to " + where + ", but it won't open with Present. Turn on the switch below.", tone: "idle" };
  if (display.isPrimary) return { text: "Ready. When you click Present, it opens full screen on " + where + ". " + LAPTOP_COVER_WARNING, tone: "warn" };
  return { text: "Ready. When you click Present, it opens full screen on " + where + ".", tone: "ready" };
}
// What will happen to a screen, as one coloured sentence.
function SummaryLine({ summary }: { summary: Summary }) {
  return (
    <div
      role="status"
      className={cx(
        "flex items-center gap-2 p-[9px_12px] rounded-2 text-[12.5px]",
        summary.tone === "live" && "bg-ok/10 text-ok",
        summary.tone === "ready" && "bg-accent-soft text-text",
        summary.tone === "idle" && "bg-panel text-muted",
        summary.tone === "warn" && "bg-warn/10 text-warn",
      )}
    >
      <span className="flex-none font-bold">{summary.tone === "live" ? "●" : summary.tone === "warn" ? "!" : summary.tone === "ready" ? "✓" : "→"}</span>
      <span>{summary.text}</span>
    </div>
  );
}

// Monitors in the order they sit on the desk, left to right.
function physicalOrder(displays: DisplayInfo[]) {
  return [...displays].sort((first, second) => first.x - second.x || first.y - second.y);
}

// What the audience output will do, as one sentence.
function audienceSummary(lumen: UseLumen): Summary {
  const { state, outputStatus } = lumen;
  const choices = audienceChoicesOf(state.outputDisplayIds, outputStatus.displays);
  if (choices.length === 0) return { text: "Not connected. Present won't show it. Pick one or more monitors to use it.", tone: "idle" };
  const plugged = audienceDisplayIdsOf(state.outputDisplayIds, outputStatus);
  const missing = choices.length - plugged.length;
  if (plugged.length === 0) {
    return { text: (choices.length === 1 ? "That monitor isn't" : "Those monitors aren't") + " plugged in. Plug one in or pick another.", tone: "warn" };
  }
  const missingText = missing > 0 ? " " + missing + (missing === 1 ? " chosen monitor isn't" : " chosen monitors aren't") + " plugged in." : "";
  const status = audienceStatus(outputStatus, state.outputEnabled, state.outputDisplayIds);
  if (status.live) return { text: status.text + "." + missingText, tone: missing > 0 ? "warn" : "live" };
  const onPrimary = plugged.some((displayId) => outputStatus.displays.find((entry) => entry.id === displayId)?.isPrimary);
  return {
    text: "Ready. When you turn it on or click Present, it shows full screen on " + monitorListText(outputStatus.displays, plugged) + "."
      + (plugged.length > 1 ? " Every one shows the same slide." : "")
      + (onPrimary ? " " + LAPTOP_COVER_WARNING : "") + missingText,
    tone: missing > 0 || onPrimary ? "warn" : "ready",
  };
}

function setBlanked(lumen: UseLumen, screenId: string, blanked: boolean) {
  lumen.patch((previousState) => ({
    stageScreens: previousState.stageScreens.map((entry) => (entry.id === screenId ? { ...entry, blanked } : entry)),
  }));
}

function BlankToggle({ lumen, screen }: { lumen: UseLumen; screen: StageScreen }) {
  return (
    <button
      onClick={() => setBlanked(lumen, screen.id, !screen.blanked)}
      aria-pressed={!!screen.blanked}
      title={screen.blanked ? "Show this screen's content again" : "Show plain black on this screen without closing it"}
      className={cx(BUTTON_CLASS, screen.blanked && "border-warn text-warn hover:text-warn")}
    >
      {screen.blanked ? "Blanked" : "Blank"}
    </button>
  );
}

function StageOutputBar({ lumen, screen, actions }: { lumen: UseLumen; screen: StageScreen; actions: ReturnType<typeof useStageActions> }) {
  const { outputStatus, stageWindows, remoteStatus, patch } = lumen;
  const target = assignedTarget(screen);
  const [showLink, setShowLink] = useState(false);
  const [copied, setCopied] = useState(false);
  const openWindow = stageWindows.find((entry) => entry.screenId === screen.id);
  const targets = stageTargets(lumen, screen.id);
  const network = remoteStatus.stageScreens.find((entry) => entry.id === screen.id);
  const updateScreen = (changes: Partial<StageScreen>) => patch((previousState) => ({
    stageScreens: previousState.stageScreens.map((entry) => (entry.id === screen.id ? { ...entry, ...changes } : entry)),
  }));
  const setHere = (next: StageTarget | undefined) => {
    if (next !== target || (openWindow && openWindow.displayId !== next)) actions.setTarget(screen, next, !!openWindow);
  };

  const orderedTargets = physicalOrder(targets.map((entry) => entry.display)).flatMap((display) => targets.filter((entry) => entry.display === display));
  const sharedWith = typeof target === "number" ? targets.find((entry) => entry.display.id === target)?.usedBy ?? null : null;
  const takenDisplay = displayName(outputStatus.displays, screen.displayId);
  const takenText = sharedWith === "audience" ? audienceDisplayName(lumen.state.audienceName) + " is on " + takenDisplay + "." : null;
  const summary = takenText
    ? { text: takenText + " Pick another monitor.", tone: "warn" as const }
    : placementSummary(lumen, screen, target, !!openWindow, sharedWith);

  return (
    <section className="flex flex-col rounded-xl border border-border bg-panel2">
      <div className="flex items-center gap-2 flex-wrap p-[10px_12px] border-b border-border">
        <span className="text-[13px] font-semibold">Where the team sees it</span>
        <span className="flex-1" />
        <StatusChip status={stageStatus(screen.id, stageWindows, remoteStatus.stageScreens, outputStatus.displays, screen.blanked)} />
        <BlankToggle lumen={lumen} screen={screen} />
        {openWindow && <button onClick={() => actions.stop(screen)} disabled={actions.busy} className={STOP_BUTTON_CLASS}>Stop</button>}
      </div>

      <div className="flex flex-col gap-3 p-3">
        <div role="group" aria-label="Where to show this screen" className="flex flex-wrap gap-1">
          <MonitorTile
            icon="none"
            label="None"
            tag="Not connected"
            tone="free"
            selected={target === undefined}
            disabled={actions.busy}
            onPick={() => setHere(undefined)}
          />
          {orderedTargets.map(({ display, usedBy }) => {
            const { tag, tone } = tileTag(lumen, display, usedBy);
            return (
              <MonitorTile
                key={display.id}
                number={outputStatus.displays.indexOf(display) + 1}
                label={displayTileLabel(outputStatus.displays, display)}
                tag={tag}
                tone={tone}
                selected={target === display.id}
                disabled={actions.busy || (!!usedBy && target !== display.id)}
                onPick={() => setHere(display.id)}
              />
            );
          })}
        </div>
        {targets.length <= 1 && (
          <div className="text-[11.5px] text-faint">Only your screen is connected. Plug in a TV or projector and it shows up here.</div>
        )}

        <SummaryLine summary={summary} />

        <div className="flex items-center gap-3">
          <span className="flex-1 min-w-0">
            <span className="block text-[12.5px] font-medium">Open with Present</span>
            <span className="block text-[11.5px] text-muted">Opens when you click Present and closes when you stop.</span>
          </span>
          <Toggle
            on={screen.withPresent !== false}
            onToggle={() => updateScreen({ withPresent: screen.withPresent === false })}
            label="Open with Present"
          />
        </div>
      </div>

      <div className="flex flex-col gap-3 p-3 border-t border-border">
        <button
          onClick={() => setShowLink((shown) => !shown)}
          aria-expanded={showLink}
          className="flex items-center gap-2 w-fit border-none bg-transparent p-0 text-[12.5px] text-muted cursor-pointer hover:text-text"
        >
          <span className={cx("transition-transform", showLink && "rotate-90")}>▸</span>
          Also show on a phone, tablet or another computer
        </button>
        {showLink && (
          !remoteStatus.running ? (
            <div className="flex items-center gap-3 text-[12.5px] text-muted">
              <span className="flex-1">Turn on Wi-Fi sharing to open this screen on a phone, tablet, TV or another computer.</span>
              <button onClick={() => getElectronRemote()?.start().catch(() => {})} className={PRIMARY_BUTTON_CLASS}>Turn on sharing</button>
            </div>
          ) : network?.url ? (
            <div className="flex gap-3 items-center max-sm:flex-col max-sm:items-start">
              {network.qrDataUrl && (
                // eslint-disable-next-line @next/next/no-img-element -- local data URL
                <img src={network.qrDataUrl} alt={"QR code for " + screen.name} className="w-24 h-24 flex-none rounded-2 bg-white p-1" />
              )}
              <div className="min-w-0 flex flex-col gap-2">
                <div className="text-[12.5px] text-muted">Scan the code or type the link into a browser on the same Wi-Fi. Double-click the page for full screen.</div>
                <div className="flex items-center gap-2 min-w-0">
                  <code className="min-w-0 truncate text-[11px] text-faint" title={network.url}>{network.url}</code>
                  <button
                    onClick={() => navigator.clipboard?.writeText(network.url ?? "").then(() => {
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1500);
                    }).catch(() => {})}
                    className={BUTTON_CLASS}
                  >
                    {copied ? "Copied" : "Copy link"}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-[12.5px] text-muted">This computer isn&apos;t on a network. Connect to Wi-Fi or turn on Windows Mobile Hotspot.</div>
          )
        )}
      </div>
    </section>
  );
}

function StageScreenPanel({ lumen, screen, actions }: { lumen: UseLumen; screen: StageScreen; actions: ReturnType<typeof useStageActions> }) {
  const { patch, stageState, askConfirm } = lumen;
  const updateScreen = (update: (current: StageScreen) => StageScreen) => {
    patch((previousState) => ({
      stageScreens: previousState.stageScreens.map((entry) => (entry.id === screen.id ? update(entry) : entry)),
    }));
  };

  const applyPreset = (presetId: string) => {
    const preset = STAGE_PRESETS.find((entry) => entry.id === presetId);
    if (!preset) return;
    askConfirm({
      title: "Replace this layout?",
      body: "The pieces on " + screen.name + " will be replaced with the " + preset.label + " layout.",
      onConfirm: () => updateScreen((current) => ({ ...current, elements: preset.elements() })),
    });
  };

  const deleteScreen = () => {
    askConfirm({
      title: "Delete stage screen?",
      body: screen.name + " will stop showing everywhere it is open.",
      danger: true,
      onConfirm: () => {
        getElectronStage()?.closeWindow(screen.id).catch(() => {});
        patch((previousState) => ({
          stageScreens: previousState.stageScreens.filter((entry) => entry.id !== screen.id),
          screensView: "overview",
        }));
      },
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2 flex-wrap">
        <input
          value={screen.name}
          onChange={(changeEvent) => updateScreen((current) => ({ ...current, name: changeEvent.target.value.slice(0, 40) }))}
          onKeyDown={(keyEvent) => keyEvent.stopPropagation()}
          aria-label="Screen name"
          className="flex-1 min-w-40 h-8 px-3 rounded-2 border border-border bg-panel2 text-[13px] font-semibold outline-none focus:border-accent"
        />
        <select
          value=""
          onChange={(changeEvent) => applyPreset(changeEvent.target.value)}
          aria-label="Start from a layout"
          className="h-8 px-2 rounded-2 border border-border bg-panel2 text-[12.5px] text-muted cursor-pointer"
        >
          <option value="" disabled>Start from a layout…</option>
          {STAGE_PRESETS.map((preset) => <option key={preset.id} value={preset.id}>{preset.label}</option>)}
        </select>
        <label className="flex items-center gap-1.5 text-[12px] text-muted">
          Background
          <input
            type="color"
            value={screen.background}
            onChange={(changeEvent) => updateScreen((current) => ({ ...current, background: changeEvent.target.value }))}
            className="w-9 h-8 rounded-1.5 border border-border bg-panel2 p-0.5 cursor-pointer"
          />
        </label>
        <button
          onClick={deleteScreen}
          title="Delete screen"
          aria-label="Delete screen"
          className="w-8 h-8 flex items-center justify-center rounded-2 border border-border bg-panel2 text-muted cursor-pointer hover:text-danger"
        >
          <TrashIcon className="w-4 h-4" />
        </button>
      </div>

      <StageDesigner key={"designer-" + screen.id} screen={screen} stageState={stageState} onChange={updateScreen} />

      <StageOutputBar key={screen.id} lumen={lumen} screen={screen} actions={actions} />
    </div>
  );
}

const AUDIENCE_LAYERS: { key: keyof UseLumen["state"]["audienceLayers"]; label: string; hint: string }[] = [
  { key: "text", label: "Lyrics & verses", hint: "The words on each slide" },
  { key: "background", label: "Background", hint: "Off shows plain black behind the words" },
  { key: "caption", label: "Bible reference", hint: "The reference under a verse" },
];

function AudiencePanel({ lumen }: { lumen: UseLumen }) {
  const { state, patch, outputStatus, gpuAccelerationDisabled, setGpuAccelerationDisabled } = lumen;
  const status = audienceStatus(outputStatus, state.outputEnabled, state.outputDisplayIds);
  const choices = audienceChoicesOf(state.outputDisplayIds, outputStatus.displays);
  // Adds or removes one monitor; the rest keep showing.
  const toggleMonitor = (displayId: number) => patch((previousState) => {
    const current = audienceChoicesOf(previousState.outputDisplayIds, outputStatus.displays);
    return { outputDisplayIds: current.includes(displayId) ? current.filter((entry) => entry !== displayId) : [...current, displayId] };
  });

  // Stage screens set to a monitor keep it; the audience can't take it from them.
  const stageOn = (displayId: number) => state.stageScreens.find((screen) => screen.displayId === displayId)?.name ?? null;

  return (
    <div className="flex flex-col gap-4">
      <input
        value={state.audienceName}
        onChange={(changeEvent) => patch({ audienceName: changeEvent.target.value.slice(0, 40) })}
        onBlur={() => patch((previousState) => ({ audienceName: previousState.audienceName.trim() }))}
        onKeyDown={(keyEvent) => keyEvent.stopPropagation()}
        placeholder={DEFAULT_AUDIENCE_NAME}
        aria-label="Screen name"
        className="w-full max-w-90 h-8 px-3 rounded-2 border border-border bg-panel2 text-[13px] font-semibold outline-none focus:border-accent placeholder:text-faint"
      />
      <div className="flex gap-5 max-lg:flex-col">
        <div className="flex-1 min-w-0 flex flex-col gap-2">
          <div className={SECTION_TITLE_CLASS}>Live preview</div>
          <FramingPreview lumen={lumen} />
          <div className="flex items-center gap-2 pt-1">
            <span className="text-[12.5px] text-muted mr-1">Clear the screen</span>
            <button
              onClick={() => patch((previousState) => ({ blank: !previousState.blank, black: false }))}
              aria-pressed={state.blank}
              title="Hide the words but keep the background (B)"
              className={cx(BUTTON_CLASS, state.blank && "border-accent bg-accent-soft text-accent hover:text-accent")}
            >
              Blank
            </button>
            <button
              onClick={() => patch((previousState) => ({ black: !previousState.black, blank: false }))}
              aria-pressed={state.black}
              title="Show plain black (Shift+B)"
              className={cx(BUTTON_CLASS, state.black && "border-accent bg-accent-soft text-accent hover:text-accent")}
            >
              Black
            </button>
            <AutoPositionCheckbox lumen={lumen} />
          </div>
        </div>
        <div className="w-80 flex-none flex flex-col gap-4 max-lg:w-full">
          <div className="flex items-center gap-3 p-3 rounded-xl border border-border bg-panel2">
            <span className="flex-1 min-w-0">
              <span className="block text-[13.5px] font-semibold truncate">{audienceDisplayName(state.audienceName)}</span>
              <StatusChip status={status} />
            </span>
            <Toggle
              on={state.outputEnabled && audienceDisplayIdsOf(state.outputDisplayIds, outputStatus).length > 0}
              disabled={audienceDisplayIdsOf(state.outputDisplayIds, outputStatus).length === 0}
              onToggle={() => patch((previousState) => ({ outputEnabled: !previousState.outputEnabled }))}
              label={audienceDisplayName(state.audienceName) + " on or off"}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <div className={SECTION_TITLE_CLASS}>What shows</div>
            <div className="rounded-xl border border-border bg-panel2 divide-y divide-border">
              {AUDIENCE_LAYERS.map((layer) => (
                <div key={layer.key} className="flex items-center gap-3 p-[9px_12px]">
                  <span className="flex-1 min-w-0">
                    <span className="block text-[12.5px] font-medium">{layer.label}</span>
                    <span className="block text-[11px] text-muted">{layer.hint}</span>
                  </span>
                  <Toggle
                    on={state.audienceLayers[layer.key]}
                    onToggle={() => patch((previousState) => ({
                      audienceLayers: { ...previousState.audienceLayers, [layer.key]: !previousState.audienceLayers[layer.key] },
                    }))}
                    label={"Show " + layer.label}
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3 p-3 rounded-xl border border-border bg-panel2">
            <span className="flex-1 min-w-0">
              <span className="block text-[13px] font-medium">Compatibility mode</span>
              <span className="block text-[11.5px] text-muted mt-0.5 leading-normal">
                {gpuAccelerationDisabled
                  ? "GPU acceleration off. Slower, but avoids blank screens on some machines. Restart to apply."
                  : "Turn on only if the output shows blank instead of the slide."}
              </span>
            </span>
            <Toggle on={gpuAccelerationDisabled} onToggle={() => setGpuAccelerationDisabled(!gpuAccelerationDisabled)} label="Compatibility mode" />
          </div>
        </div>
      </div>

      <section className="flex flex-col rounded-xl border border-border bg-panel2">
        <div className="flex items-center gap-2 flex-wrap p-[10px_12px] border-b border-border">
          <span className="text-[13px] font-semibold">Where the congregation sees it</span>
          <span className="text-[11.5px] text-muted">Pick every screen the congregation can see. They all show the same thing.</span>
        </div>
        <div className="flex flex-col gap-3 p-3">
          <div role="group" aria-label="Where to show the main output" className="flex flex-wrap gap-1">
            <MonitorTile
              icon="none"
              label="None"
              tag="Not connected"
              tone="free"
              selected={choices.length === 0}
              onPick={() => patch({ outputDisplayIds: [] })}
            />
            {physicalOrder(outputStatus.displays).map((display) => {
              const takenBy = stageOn(display.id);
              const selected = choices.includes(display.id);
              return (
                <MonitorTile
                  key={display.id}
                  number={outputStatus.displays.indexOf(display) + 1}
                  label={displayTileLabel(outputStatus.displays, display)}
                  tag={takenBy ? takenBy + " is here" : display.isPrimary ? LAPTOP_TILE_TAG : "Free · " + displaySize(display)}
                  tone={takenBy ? "warn" : "free"}
                  selected={selected}
                  disabled={!!takenBy && !selected}
                  onPick={() => toggleMonitor(display.id)}
                />
              );
            })}
          </div>
          <SummaryLine summary={audienceSummary(lumen)} />
        </div>
      </section>
    </div>
  );
}

function ScreenCard({
  title, kind, status, onOpen, preview, actions,
}: {
  title: string; kind: string; status: ScreenStatus; onOpen: () => void; preview: React.ReactNode; actions: React.ReactNode;
}) {
  return (
    <div className="flex flex-col rounded-xl border border-border bg-panel2 overflow-hidden">
      <button onClick={onOpen} className="flex flex-col gap-2 p-2.5 border-none bg-transparent text-left cursor-pointer hover:bg-raise" aria-label={"Open " + title}>
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[13px] font-semibold truncate">{title}</span>
          <span className="text-[10.5px] uppercase tracking-[.06em] text-faint flex-none">{kind}</span>
        </div>
        {preview}
      </button>
      <div className="flex items-center gap-2 p-[8px_10px] border-t border-border">
        <span className="flex-1 min-w-0"><StatusChip status={status} /></span>
        {actions}
      </div>
    </div>
  );
}

function Overview({ lumen, actions }: { lumen: UseLumen; actions: ReturnType<typeof useStageActions> }) {
  const { state, patch, outputStatus, stageWindows, remoteStatus, stageState } = lumen;
  return (
    <div className="grid gap-4 grid-cols-[repeat(auto-fill,minmax(300px,1fr))]">
      <ScreenCard
        title={audienceDisplayName(state.audienceName)}
        kind="Audience"
        status={audienceStatus(outputStatus, state.outputEnabled, state.outputDisplayIds)}
        onOpen={() => patch({ screensView: "audience" })}
        preview={<AudiencePreview lumen={lumen} />}
        actions={audienceDisplayIdsOf(state.outputDisplayIds, outputStatus).length === 0 ? (
          <button onClick={() => patch({ screensView: "audience" })} className={BUTTON_CLASS}>Choose a monitor</button>
        ) : state.outputEnabled ? (
          <button onClick={() => patch({ outputEnabled: false })} className={STOP_BUTTON_CLASS}>Stop</button>
        ) : (
          <button onClick={() => patch({ outputEnabled: true })} className={PRIMARY_BUTTON_CLASS}>Show</button>
        )}
      />
      {state.stageScreens.map((screen) => {
        const open = stageWindows.some((entry) => entry.screenId === screen.id);
        return (
          <ScreenCard
            key={screen.id}
            title={screen.name}
            kind="Stage"
            status={stageStatus(screen.id, stageWindows, remoteStatus.stageScreens, outputStatus.displays, screen.blanked)}
            onOpen={() => patch({ screensView: screen.id })}
            preview={<StagePreview screen={screen} stageState={stageState} />}
            actions={open ? (
              <>
                <BlankToggle lumen={lumen} screen={screen} />
                <button onClick={() => actions.stop(screen)} disabled={actions.busy} className={STOP_BUTTON_CLASS}>Stop</button>
              </>
            ) : (
              (() => {
                const target = assignedTarget(screen);
                if (target === undefined) {
                  return <button onClick={() => patch({ screensView: screen.id })} className={BUTTON_CLASS}>Choose a monitor</button>;
                }
                return (
                  <button
                    onClick={() => actions.show(screen, target)}
                    disabled={actions.busy}
                    title={"Shows full screen on " + displayName(outputStatus.displays, target)}
                    className={PRIMARY_BUTTON_CLASS}
                  >
                    Show
                  </button>
                );
              })()
            )}
          />
        );
      })}
      {state.stageScreens.length === 0 && (
        <div className="flex flex-col justify-center gap-1.5 p-4 rounded-xl border border-dashed border-border2 text-[12.5px] text-muted">
          <span className="text-[13.5px] font-semibold text-text">Add a stage screen</span>
          Give the worship team their own screen with lyrics, chords, what&apos;s next, a clock and your messages.
          Pick a starting layout under Stage on the left.
        </div>
      )}
    </div>
  );
}

// Screens tab main area: every screen at a glance, or one screen's controls.
export function ScreensMain({ lumen }: { lumen: UseLumen }) {
  const { state } = lumen;
  const actions = useStageActions(lumen);
  const stageScreen = state.stageScreens.find((screen) => screen.id === state.screensView);
  const view = state.screensView === "audience" ? "audience" : stageScreen ? "stage" : "overview";
  const title = view === "audience" ? audienceDisplayName(state.audienceName) : stageScreen ? stageScreen.name : "All screens";

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-[16px_20px] flex flex-col gap-4">
      <div className="flex items-baseline gap-3">
        <h2 className="m-0 text-[16px] font-semibold tracking-[-0.02em] truncate">{title}</h2>
        <span className="text-[12.5px] text-muted">
          {view === "audience" ? "What the congregation sees." : view === "stage" ? "Drag the pieces, then choose where it shows below." : "Live view of every screen."}
        </span>
      </div>
      {actions.error && (
        <div className="flex items-center gap-2 p-[9px_12px] rounded-2.5 border border-danger text-danger text-[12.5px]">
          <span className="flex-1">{actions.error}</span>
          <button onClick={() => actions.setError(null)} aria-label="Dismiss" className="border-none bg-transparent text-danger cursor-pointer">✕</button>
        </div>
      )}
      {view === "overview" && <Overview lumen={lumen} actions={actions} />}
      {view === "audience" && <AudiencePanel lumen={lumen} />}
      {view === "stage" && stageScreen && <StageScreenPanel lumen={lumen} screen={stageScreen} actions={actions} />}
    </div>
  );
}
