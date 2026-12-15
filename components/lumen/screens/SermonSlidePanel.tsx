"use client";

import { slideSettingsOf, type SlideSourceSettings, type StageScreen } from "../stage/stageLayout";
import type { UseLumen } from "../useLumen";
import { SettingRow, Toggle } from "./screenParts";
import { updateScreen } from "./screenActions";

const SCENE_STEPS = "In the source's Properties, set Page permissions to Advanced access to OBS, and keep the source in both scenes.";

const PANEL_LABEL_CLASS = "text-[11px] font-semibold tracking-[.08em] uppercase text-muted";

function useSlideSettings(lumen: UseLumen, screen: StageScreen) {
  const settings = slideSettingsOf(screen);
  const change = (changes: Partial<SlideSourceSettings>) => updateScreen(lumen, screen.id, (current) => ({
    ...current, slide: { ...slideSettingsOf(current), ...changes },
  }));
  return { settings, change };
}

function ToggleRow({ label, hint, on, onToggle }: { label: string; hint: string; on: boolean; onToggle: () => void }) {
  return (
    <div className="flex items-start gap-3">
      <div className="flex-1 min-w-0 flex flex-col gap-0.5">
        <span className="text-[12.5px]">{label}</span>
        <span className="text-[11.5px] text-faint leading-snug">{hint}</span>
      </div>
      <Toggle on={on} onToggle={onToggle} label={label} />
    </div>
  );
}

// The designer's Sermon side panel: whether sermons show their real slide on the stream, and how.
export function SermonSlideSettings({ lumen, screen }: { lumen: UseLumen; screen: StageScreen }) {
  const { settings, change } = useSlideSettings(lumen, screen);
  const showsSlide = settings.content === "sermons";
  return (
    <section className="flex flex-col gap-3">
      <div className={PANEL_LABEL_CLASS}>Sermon slide</div>
      <ToggleRow
        label="Show the sermon slide"
        hint={showsSlide ? "The real slide, as the congregation sees it, where you place it" : "Nothing shows on the stream during a sermon"}
        on={showsSlide}
        onToggle={() => change({ content: showsSlide ? "none" : "sermons" })}
      />
      {showsSlide && (
        <>
          <ToggleRow
            label="Slide background"
            hint={settings.background ? "The whole slide, as on the projector" : "Only the words, shapes and pictures, see-through behind"}
            on={settings.background}
            onToggle={() => change({ background: !settings.background })}
          />
          <ToggleRow label="Video sound" hint="Lets a slide's video play its sound in OBS" on={settings.sound} onToggle={() => change({ sound: !settings.sound })} />
        </>
      )}
    </section>
  );
}

function SceneNameField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <input
      value={value}
      onChange={(changeEvent) => onChange(changeEvent.target.value.slice(0, 60))}
      onKeyDown={(keyEvent) => keyEvent.stopPropagation()}
      aria-label={label}
      className="w-40 h-8 px-2.5 border border-border bg-panel text-[12.5px] outline-none focus:border-accent"
    />
  );
}

// Switching OBS scenes when a sermon starts or ends.
export function ObsSceneSettings({ lumen, screen }: { lumen: UseLumen; screen: StageScreen }) {
  const { settings, change } = useSlideSettings(lumen, screen);
  const changeScenes = (changes: Partial<SlideSourceSettings["scenes"]>) => change({ scenes: { ...settings.scenes, ...changes } });
  return (
    <section className="flex flex-col border border-border bg-panel2">
      <div className="p-[10px_12px] border-b border-border text-[13px] font-semibold">OBS scenes</div>
      <div className="divide-y divide-border">
        <SettingRow label="Switch OBS scenes" hint={settings.scenes.enabled ? SCENE_STEPS : "Changes the OBS scene when a sermon starts or ends"}>
          <Toggle on={settings.scenes.enabled} onToggle={() => changeScenes({ enabled: !settings.scenes.enabled })} label="Switch OBS scenes" />
        </SettingRow>
        {settings.scenes.enabled && (
          <>
            <SettingRow label="Scene for sermons">
              <SceneNameField label="Scene for sermons" value={settings.scenes.sermon} onChange={(sermon) => changeScenes({ sermon })} />
            </SettingRow>
            <SettingRow label="Scene for everything else" hint="Songs and Bible verses">
              <SceneNameField label="Scene for everything else" value={settings.scenes.other} onChange={(other) => changeScenes({ other })} />
            </SettingRow>
          </>
        )}
      </div>
    </section>
  );
}
