"use client";

import { useEffect, useState } from "react";
import { cx } from "../cx";
import { getElectronRemote } from "../electron-bridges/electronRemote";
import { getElectronStage } from "../electron-bridges/electronStage";
import { DEFAULT_OVERLAY_SETTINGS, OVERLAY_FONTS, type OverlaySettings, type StageScreen } from "../stage/stageLayout";
import type { UseLumen } from "../useLumen";
import { BUTTON_CLASS, CopyButton, PRIMARY_BUTTON_CLASS, StatusChip, Toggle } from "./screenParts";
import { overlayStatus } from "./screenStatus";

const SETTING_ROW_CLASS = "flex items-center gap-3 p-[9px_12px]";

function updateScreen(lumen: UseLumen, screenId: string, update: (screen: StageScreen) => StageScreen) {
  lumen.patch((previousState) => ({
    stageScreens: previousState.stageScreens.map((entry) => (entry.id === screenId ? update(entry) : entry)),
  }));
}

function SettingRow({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className={SETTING_ROW_CLASS}>
      <span className="flex-1 min-w-0">
        <span className="block text-[12.5px] font-medium">{label}</span>
        {hint && <span className="block text-[11px] text-muted">{hint}</span>}
      </span>
      {children}
    </div>
  );
}

// How an overlay's words look on the stream: font, shadow, outline, fade, and whether sermon text shows.
export function OverlayStyleSettings({ lumen, screen }: { lumen: UseLumen; screen: StageScreen }) {
  const settings = screen.overlay ?? DEFAULT_OVERLAY_SETTINGS;
  const change = (changes: Partial<OverlaySettings>) => updateScreen(lumen, screen.id, (current) => ({
    ...current, overlay: { ...(current.overlay ?? DEFAULT_OVERLAY_SETTINGS), ...changes },
  }));

  return (
    <section className="flex flex-col rounded-xl border border-border bg-panel2">
      <div className="p-[10px_12px] border-b border-border text-[13px] font-semibold">How the words look</div>
      <div className="divide-y divide-border">
        <SettingRow label="Font">
          <div className="flex gap-1 p-0.75 rounded-2.25 border border-border bg-panel">
            {OVERLAY_FONTS.map((font) => (
              <button
                key={font.id}
                onClick={() => change({ font: font.id })}
                aria-pressed={settings.font === font.id}
                style={{ fontFamily: font.stack }}
                className={cx(
                  "h-7 px-2.5 rounded-1.75 border-none text-[12px] cursor-pointer",
                  settings.font === font.id ? "bg-accent-soft text-accent font-semibold" : "bg-transparent text-muted hover:text-text"
                )}
              >
                {font.label}
              </button>
            ))}
          </div>
        </SettingRow>
        <SettingRow label="Shadow" hint="Keeps the words readable over a bright camera picture">
          <Toggle on={settings.shadow} onToggle={() => change({ shadow: !settings.shadow })} label="Shadow" />
        </SettingRow>
        <SettingRow label="Outline" hint="A thin dark edge around every letter">
          <Toggle on={settings.outline} onToggle={() => change({ outline: !settings.outline })} label="Outline" />
        </SettingRow>
        <SettingRow label="Fade" hint={settings.fadeMs === 0 ? "Words change at once" : "Words fade over " + (settings.fadeMs / 1000).toFixed(1) + " s"}>
          <input
            type="range"
            min={0}
            max={1000}
            step={50}
            value={settings.fadeMs}
            onChange={(changeEvent) => change({ fadeMs: Number(changeEvent.target.value) })}
            aria-label="Fade length"
            className="w-36 accent-accent"
          />
        </SettingRow>
        <SettingRow label="Sermon text" hint="Shows the words of sermon slides too, without their design">
          <Toggle on={settings.showSermons} onToggle={() => change({ showSermons: !settings.showSermons })} label="Show sermon text" />
        </SettingRow>
      </div>
    </section>
  );
}

// The address OBS on this computer opens; asked for once the screen list has reached Lumen's server.
function useLocalOverlayUrl(lumen: UseLumen, screenId: string) {
  const [url, setUrl] = useState<string | null>(null);
  const { stageScreens } = lumen.state;
  const known = stageScreens.some((screen) => screen.id === screenId);
  useEffect(() => {
    const electronStage = getElectronStage();
    if (!electronStage?.localUrl || !known) return;
    let cancelled = false;
    electronStage.setScreens(stageScreens)
      .then(() => electronStage.localUrl?.(screenId))
      .then((localUrl) => { if (!cancelled) setUrl(localUrl ?? null); })
      .catch(() => {});
    return () => { cancelled = true; };
    // The address only depends on the screen, not on edits to its layout.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screenId, known]);
  return url;
}

const OBS_STEPS = [
  "In OBS, under Sources, click + and choose Browser.",
  "Paste the address into URL and set Width 1920 and Height 1080.",
  "Put the source above your camera. The words show while you present and go when you Blank or stop.",
];

// Where the overlay goes: the address to paste into OBS, its status, and hiding it from the stream.
export function OverlayOutputBar({ lumen, screen }: { lumen: UseLumen; screen: StageScreen }) {
  const { remoteStatus } = lumen;
  const localUrl = useLocalOverlayUrl(lumen, screen.id);
  const [showOther, setShowOther] = useState(false);
  const network = remoteStatus.stageScreens.find((entry) => entry.id === screen.id);
  const hidden = !!screen.blanked;

  return (
    <section className="flex flex-col rounded-xl border border-border bg-panel2">
      <div className="flex items-center gap-2 flex-wrap p-[10px_12px] border-b border-border">
        <span className="text-[13px] font-semibold">Add it to OBS</span>
        <span className="flex-1" />
        <StatusChip status={overlayStatus(screen.id, remoteStatus.stageScreens, hidden)} />
        <button
          onClick={() => updateScreen(lumen, screen.id, (current) => ({ ...current, blanked: !current.blanked }))}
          aria-pressed={hidden}
          title={hidden ? "Show the words on the stream again" : "Take the words off the stream without changing the room's screens"}
          className={cx(BUTTON_CLASS, hidden && "border-warn text-warn hover:text-warn")}
        >
          {hidden ? "Hidden" : "Hide from stream"}
        </button>
      </div>

      <div className="flex flex-col gap-3 p-3">
        <div className="flex items-center gap-2 min-w-0">
          <code className="flex-1 min-w-0 truncate px-2.5 py-1.5 rounded-2 border border-border bg-panel text-[12px]" title={localUrl ?? undefined}>
            {localUrl ?? "Getting the address…"}
          </code>
          {localUrl && <CopyButton text={localUrl} label="Copy address" />}
        </div>
        <ol className="m-0 pl-5 flex flex-col gap-1 text-[12.5px] text-muted">
          {OBS_STEPS.map((step) => <li key={step}>{step}</li>)}
        </ol>
        <div className="text-[11.5px] text-faint">
          The address stays the same each time Lumen starts, so OBS reconnects by itself. Leave Lumen open while you stream.
        </div>
      </div>

      <div className="flex flex-col gap-3 p-3 border-t border-border">
        <button
          onClick={() => setShowOther((shown) => !shown)}
          aria-expanded={showOther}
          className="flex items-center gap-2 w-fit border-none bg-transparent p-0 text-[12.5px] text-muted cursor-pointer hover:text-text"
        >
          <span className={cx("transition-transform", showOther && "rotate-90")}>▸</span>
          OBS is on another computer
        </button>
        {showOther && (
          !remoteStatus.running ? (
            <div className="flex items-center gap-3 text-[12.5px] text-muted">
              <span className="flex-1">Turn on Wi-Fi sharing to send the overlay to another computer on the same network.</span>
              <button onClick={() => getElectronRemote()?.start().catch(() => {})} className={PRIMARY_BUTTON_CLASS}>Turn on sharing</button>
            </div>
          ) : network?.url ? (
            <div className="flex flex-col gap-2">
              <div className="text-[12.5px] text-muted">Use this address in OBS on the other computer. Turn sharing on again after Lumen restarts.</div>
              <div className="flex items-center gap-2 min-w-0">
                <code className="min-w-0 truncate text-[11px] text-faint" title={network.url}>{network.url}</code>
                <CopyButton text={network.url} label="Copy address" />
              </div>
            </div>
          ) : (
            <div className="text-[12.5px] text-muted">This computer isn&apos;t on a network. Connect to Wi-Fi or a network cable.</div>
          )
        )}
      </div>
    </section>
  );
}
