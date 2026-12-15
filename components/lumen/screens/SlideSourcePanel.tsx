"use client";

import { DEFAULT_SLIDE_SETTINGS, type SlideSourceSettings, type StageScreen } from "../stage/stageLayout";
import type { UseLumen } from "../useLumen";
import { OverlayOutputBar } from "./OverlayPanel";
import { ChoiceGroup, SettingRow, Toggle } from "./screenParts";
import { updateScreen } from "./screenActions";
import { SlideFrameEditor } from "./SlideFrameEditor";

const SLIDE_STEPS = [
  "In OBS, under Sources, click + and choose Browser.",
  "Paste the address into URL and set Width 1920 and Height 1080. Leave it full size, above your camera.",
  "Lumen puts the slide where you placed it above. Put your camera in the space beside it: right-click the camera, Transform, Edit Transform, and type its position and size.",
  "Turn on Control audio via OBS if you want the slide's video sound in the stream.",
];

const SCENE_STEPS = "In the source's Properties, set Page permissions to Advanced access to OBS, and keep the source in both scenes.";

function SceneNameField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <input
      value={value}
      onChange={(changeEvent) => onChange(changeEvent.target.value.slice(0, 60))}
      onKeyDown={(keyEvent) => keyEvent.stopPropagation()}
      aria-label={label}
      className="w-40 h-8 px-2.5 rounded-2 border border-border bg-panel text-[12.5px] outline-none focus:border-accent"
    />
  );
}

// A full-slide source's controls: what reaches the stream, how it looks, OBS scene switching and the address for OBS.
export function SlideSourcePanel({ lumen, screen }: { lumen: UseLumen; screen: StageScreen }) {
  const settings = screen.slide ?? DEFAULT_SLIDE_SETTINGS;
  const change = (changes: Partial<SlideSourceSettings>) => updateScreen(lumen, screen.id, (current) => ({
    ...current, slide: { ...(current.slide ?? DEFAULT_SLIDE_SETTINGS), ...changes },
  }));
  const changeScenes = (changes: Partial<SlideSourceSettings["scenes"]>) => change({ scenes: { ...settings.scenes, ...changes } });

  return (
    <>
      <SlideFrameEditor lumen={lumen} screen={screen} onChange={(frame) => change({ frame })} />

      <section className="flex flex-col rounded-xl border border-border bg-panel2">
        <div className="p-[10px_12px] border-b border-border text-[13px] font-semibold">What the stream shows</div>
        <div className="divide-y divide-border">
          <SettingRow
            label="Show"
            hint={settings.content === "sermons" ? "Songs and Bible verses stay off this source" : "Every slide, as the congregation sees it"}
          >
            <ChoiceGroup
              label="Show"
              options={[{ id: "sermons", label: "Sermons only" }, { id: "all", label: "Every slide" }]}
              value={settings.content}
              onChange={(content) => change({ content })}
            />
          </SettingRow>
          <SettingRow
            label="Slide background"
            hint={settings.background ? "The whole slide, as on the projector" : "Only the words, shapes and pictures, see-through behind"}
          >
            <Toggle on={settings.background} onToggle={() => change({ background: !settings.background })} label="Slide background" />
          </SettingRow>
          <SettingRow label="Video sound" hint="Lets a slide's video play its sound in OBS">
            <Toggle on={settings.sound} onToggle={() => change({ sound: !settings.sound })} label="Video sound" />
          </SettingRow>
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

      <OverlayOutputBar key={screen.id} lumen={lumen} screen={screen} steps={SLIDE_STEPS} otherComputer={false} />
    </>
  );
}
