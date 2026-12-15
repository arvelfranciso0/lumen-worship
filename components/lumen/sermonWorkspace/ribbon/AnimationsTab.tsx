"use client";

import { cx } from "../../cx";
import type { SlideAnimation } from "../../data";
import { EFFECTS, START_OPTIONS, newAnimation, withEffect } from "../../sermons/slideAnimation";
import { EffectOptionsFields, KIND_GROUPS, millisecondsOf, secondsOf, setField, type EffectKind } from "../animationParts";
import type { SermonEditor } from "../useSermonEditor";
import { rangeEnd, rangeStart } from "../RichTextEditable";
import { RibbonButton, RibbonGallery, RibbonGroup, RibbonMenu, RibbonNumber, RibbonStack } from "../../workspace/RibbonParts";
import { PainterIcon, PaneIcon, PreviewIcon, StarAddIcon } from "../../workspace/ribbonIcons";

type EffectPick = (kind: EffectKind, effectId: string) => void;

function EffectTile({ kind, effectId, active, onPick, compact }: {
  kind: EffectKind; effectId: string; active: boolean; onPick: EffectPick; compact?: boolean;
}) {
  const effect = EFFECTS.find((candidate) => candidate.id === effectId);
  const group = KIND_GROUPS.find((candidate) => candidate.kind === kind);
  if (!effect || !group) return null;
  const label = kind === "exit" ? effect.exitLabel ?? effect.label : effect.label;
  return (
    <button
      onClick={() => onPick(kind, effectId)}
      aria-pressed={active}
      title={group.label + ": " + label}
      className={cx(
        "flex flex-col items-center justify-center gap-0.5 rounded-1.25 border px-0.5 cursor-pointer",
        compact ? "w-[78px] h-6 flex-row gap-1 justify-start px-1 snap-start" : "h-12",
        active ? "border-accent bg-accent-soft" : "border-transparent hover:border-border2 hover:bg-raise"
      )}
    >
      <span className={cx("leading-none", compact ? "text-[11px]" : "text-[15px]", group.starClass)}>★</span>
      <span className={cx("leading-tight text-muted", compact ? "text-[10px] truncate" : "text-[10px] text-center line-clamp-2")}>{label}</span>
    </button>
  );
}

// Every effect in gallery order: entrances, then emphasis, then exits.
const GALLERY_EFFECTS = KIND_GROUPS.flatMap((group) => EFFECTS
  .filter((effect) => effect.kinds.includes(group.kind))
  .map((effect) => ({ kind: group.kind, effectId: effect.id })));

// Every effect, grouped as Entrance, Emphasis and Exit.
function EffectGallery({ isActive, onPick }: { isActive: (kind: EffectKind, effectId: string) => boolean; onPick: EffectPick }) {
  return (
    <div className="flex flex-col gap-2">
      {KIND_GROUPS.map((group) => (
        <div key={group.kind} className="flex flex-col gap-1">
          <div className="text-[11px] font-semibold text-faint px-0.5">{group.label}</div>
          <div className="grid grid-cols-6 gap-1">
            {EFFECTS.filter((effect) => effect.kinds.includes(group.kind)).map((effect) => (
              <EffectTile key={effect.id} kind={group.kind} effectId={effect.id} active={isActive(group.kind, effect.id)} onPick={onPick} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// Animations: preview, the effect gallery and options, adding more, the pane, the painter, and timing.
export function AnimationsTab({ editor, paneOpen, onTogglePane }: { editor: SermonEditor; paneOpen: boolean; onTogglePane: () => void }) {
  const { selectedBox, selectedAnimation, animations, timeline } = editor;
  const editing = selectedAnimation && selectedBox && selectedAnimation.boxId === selectedBox.id ? selectedAnimation : null;
  const canChange = !!editing && editing.kind !== "blank";
  const noBoxHint = editor.designed ? "Select a text box on the slide first" : "Double-click the slide's text, or insert a text box, first";

  // Text highlighted in the selected box: an effect picked now animates only those words, like PowerPoint's paragraphs.
  const selection = editor.textSelection;
  const highlighted = selection && !selection.cell && selectedBox && selection.boxId === selectedBox.id && editor.selectedBoxes.length <= 1
    ? { start: rangeStart(selection.range), end: rangeEnd(selection.range) } : null;
  const textRange = highlighted && selectedBox && selectedBox.text.slice(highlighted.start, highlighted.end).trim() ? highlighted : null;
  const sameRange = (animation: SlideAnimation) => !!textRange && animation.range?.start === textRange.start && animation.range.end === textRange.end;

  const update = (animationId: string, change: (animation: SlideAnimation) => SlideAnimation) => {
    editor.setAnimations((previous) => previous.map((animation) => (animation.id === animationId ? change(animation) : animation)));
  };

  // Adds the effect to every selected box; an entrance goes before a box's fill-in blanks, so its words show first.
  const addEffect: EffectPick = (kind, effectId) => {
    if (!selectedBox) return;
    const targets = editor.selectedBoxes.length > 0 ? editor.selectedBoxes : [selectedBox];
    const added = targets.map((box) => ({ ...newAnimation(box.id, kind, effectId), ...(textRange ? { range: textRange } : {}) }));
    editor.setAnimations((previous) => added.reduce((list, animation) => {
      const firstBlank = kind === "entrance"
        ? list.findIndex((existing) => existing.boxId === animation.boxId && existing.kind === "blank") : -1;
      return firstBlank === -1 ? [...list, animation] : [...list.slice(0, firstBlank), animation, ...list.slice(firstBlank)];
    }, previous));
    if (added.length === 1) editor.selectAnimation(added[0]);
  };

  // The highlighted words' effects, or the whole box's when no text is highlighted.
  const sameScope = (animation: SlideAnimation) => (textRange ? sameRange(animation) : !animation.range);
  const boxEffects = selectedBox && editor.selectedBoxes.length <= 1
    ? animations.filter((animation) => animation.boxId === selectedBox.id && animation.kind !== "blank") : [];

  // The box's effect of this kind a gallery pick changes: the one being edited, else its last one; none means add.
  const effectToChange = (kind: EffectKind) => {
    if (editor.selectedBoxes.length > 1) return null;
    if (canChange && editing && editing.kind === kind && (!textRange || sameRange(editing))) return editing;
    return boxEffects.filter((animation) => animation.kind === kind && sameScope(animation)).at(-1) ?? null;
  };

  // The box's animations that light up this gallery tile.
  const matchesOf = (kind: EffectKind, effectId: string) => boxEffects.filter((animation) => animation.kind === kind && animation.effect === effectId
    && (sameScope(animation) || (animation.id === editing?.id && !textRange)));

  // Like PowerPoint's gallery, but an effect of another kind joins the box's others, so an entrance and an exit sit together;
  // picking a tile that's already on takes that effect off.
  const changeOrAdd: EffectPick = (kind, effectId) => {
    const matches = matchesOf(kind, effectId);
    if (matches.length > 0) {
      const removedIds = new Set(matches.map((animation) => animation.id));
      editor.setAnimations((previous) => previous.filter((animation) => !removedIds.has(animation.id)));
      editor.selectAnimation(boxEffects.filter((animation) => !removedIds.has(animation.id)).at(-1) ?? null);
      return;
    }
    const target = effectToChange(kind);
    if (!target) { addEffect(kind, effectId); return; }
    const changed = withEffect(target, kind, effectId);
    update(target.id, () => changed);
    editor.selectAnimation(changed);
  };

  const move = (offset: -1 | 1) => {
    if (!selectedAnimation) return;
    editor.setAnimations((previous) => {
      const index = previous.findIndex((animation) => animation.id === selectedAnimation.id);
      const target = index + offset;
      if (index === -1 || target < 0 || target >= previous.length) return previous;
      const next = previous.slice();
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const selectedIndex = selectedAnimation ? animations.findIndex((animation) => animation.id === selectedAnimation.id) : -1;
  const isActive = (kind: EffectKind, effectId: string) => matchesOf(kind, effectId).length > 0;
  const boxHasEffects = !!selectedBox && animations.some((animation) => animation.boxId === selectedBox.id && animation.kind !== "blank");

  return (
    <>
      <RibbonGroup label="Preview">
        <RibbonButton
          large
          icon={<PreviewIcon />}
          label={editor.preview ? "Stop" : "Preview"}
          disabled={animations.length === 0}
          onClick={() => (editor.preview ? editor.stopPreview() : editor.startPreview())}
          title={timeline.steps > 0 ? "Plays this slide's animations; Next plays them in " + timeline.steps + (timeline.steps === 1 ? " step" : " steps") : "Plays this slide's animations"}
        />
      </RibbonGroup>

      <RibbonGroup label="Animation">
        <div className={cx("h-full flex items-center gap-1", !selectedBox && "opacity-45")} title={selectedBox ? undefined : noBoxHint}>
          <RibbonGallery
            label="Effects"
            columns={6}
            activeIndex={GALLERY_EFFECTS.findIndex((tile) => isActive(tile.kind, tile.effectId))}
          >
            {GALLERY_EFFECTS.map((tile) => (
              <EffectTile
                key={tile.kind + tile.effectId}
                compact
                kind={tile.kind}
                effectId={tile.effectId}
                active={isActive(tile.kind, tile.effectId)}
                onPick={selectedBox ? changeOrAdd : () => {}}
              />
            ))}
          </RibbonGallery>
          <RibbonMenu
            large
            disabled={!editing}
            icon={<span className="text-[18px] leading-none">⚙</span>}
            label="Effect Options"
            panelClassName="w-72 p-3"
          >
            {() => editing && <EffectOptionsFields key={editing.id} animation={editing} onChange={(change) => update(editing.id, change)} />}
          </RibbonMenu>
        </div>
      </RibbonGroup>

      <RibbonGroup label="Advanced Animation">
        <RibbonMenu large disabled={!selectedBox} icon={<StarAddIcon />} label="Add Animation" panelClassName="w-[420px] p-3">
          {(close) => (
            <EffectGallery isActive={() => false} onPick={(kind, effectId) => { addEffect(kind, effectId); close(); }} />
          )}
        </RibbonMenu>
        <RibbonStack>
          <RibbonButton icon={<PaneIcon />} label="Animation Pane" active={paneOpen} onClick={onTogglePane} />
          <RibbonButton
            icon={<PainterIcon />}
            label={editor.painterSourceId ? "Click a box…" : "Animation Painter"}
            active={!!editor.painterSourceId}
            disabled={!boxHasEffects && !editor.painterSourceId}
            onClick={() => editor.setPainterSourceId(editor.painterSourceId ? null : selectedBox?.id ?? null)}
            title="Copies this box's animations; then click another box to give it the same ones (Esc cancels)"
          />
        </RibbonStack>
      </RibbonGroup>

      <RibbonGroup label="Timing">
        <RibbonStack className={cx(!selectedAnimation && "opacity-45")}>
          <label className="flex items-center gap-1.5 text-[11.5px] text-muted">
            Start
            <select
              value={selectedAnimation?.start ?? "click"}
              disabled={!selectedAnimation}
              onChange={(changeEvent) => selectedAnimation && update(selectedAnimation.id, (current) => setField(current, "start", changeEvent.target.value as SlideAnimation["start"]))}
              className="w-34 h-6.5 px-1 rounded-1.25 border border-border bg-panel text-[12px] text-text"
            >
              {START_OPTIONS.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
            </select>
          </label>
          <div className="flex items-center gap-2">
            <RibbonNumber
              label="Duration"
              value={Number(secondsOf(selectedAnimation?.durationMs ?? 500))}
              min={0.05}
              max={20}
              step={0.1}
              disabled={!selectedAnimation || selectedAnimation.effect === "appear"}
              onChange={(seconds) => selectedAnimation && update(selectedAnimation.id, (current) => ({ ...current, durationMs: Math.max(50, millisecondsOf(String(seconds), 500)) }))}
            />
            <RibbonNumber
              label="Delay"
              value={Number(secondsOf(selectedAnimation?.delayMs ?? 0))}
              min={0}
              max={60}
              step={0.1}
              disabled={!selectedAnimation}
              onChange={(seconds) => selectedAnimation && update(selectedAnimation.id, (current) => ({ ...current, delayMs: millisecondsOf(String(seconds), 0) }))}
            />
          </div>
        </RibbonStack>
        <RibbonStack>
          <RibbonButton label="▲ Move Earlier" disabled={selectedIndex <= 0} onClick={() => move(-1)} />
          <RibbonButton label="▼ Move Later" disabled={selectedIndex === -1 || selectedIndex >= animations.length - 1} onClick={() => move(1)} />
        </RibbonStack>
      </RibbonGroup>
    </>
  );
}
