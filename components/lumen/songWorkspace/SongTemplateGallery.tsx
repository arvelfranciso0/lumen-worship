"use client";

import { useState } from "react";
import { cx } from "../cx";
import { fontClassOf, LYRIC_FONTS, type LookOption, type SongStyle } from "../data";
import { MOTION_DESIGNS } from "../media/motionBackgrounds";
import { LookBackground } from "../presentation/LookBackground";
import { SONG_TEMPLATE_LABELS, SONG_TEMPLATE_SAMPLES, songTemplateOf, songTemplatesIn, songTemplateStyle, templateTints, type SongTemplate } from "../song/songTemplates";
import { SYSTEM_SONG_STYLE } from "../song/songStyle";
import type { UseLumen } from "../useLumen";
import { TemplatePreviewFrame } from "../workspace/TemplatePreviewFrame";
import { TemplateSections } from "../workspace/TemplateSections";

const SECTIONS = SONG_TEMPLATE_LABELS.map((label) => ({ label, items: songTemplatesIn(label) }));
const ALL_TEMPLATES = SECTIONS.flatMap((section) => section.items);

// A template's picture: its background (moving while the pointer is over it) with a sample line in its lyric style.
function TemplatePicture({ look, style, sample, moving, textSize = 15 }: { look: LookOption; style: SongStyle; sample: string; moving: boolean; textSize?: number }) {
  const { bold, italic, color, outlineWidth = 0, outlineColor } = style.lyricStyle;
  const lightLook = "light" in look && !!look.light;
  return (
    <>
      <LookBackground look={look} preview={!moving} />
      <span
        className={cx("relative flex-1 flex items-center justify-center px-[6%] text-center leading-tight", fontClassOf(style.font))}
        style={{
          color: color || (lightLook ? "#1a1a1a" : "#ffffff"), fontWeight: bold ? 700 : 500, fontStyle: italic ? "italic" : "normal",
          fontSize: Math.round(textSize * Math.min(style.scale, 1.2)) + "px",
          WebkitTextStroke: outlineWidth > 0 ? (Math.min(outlineWidth, 1.5) / 2) * (textSize / 15) + "px " + (outlineColor || "#000000") : undefined,
          paintOrder: "stroke fill", textShadow: outlineWidth > 0 ? undefined : "0 1px 3px rgba(0,0,0,.6)",
        }}
      >
        {sample}
      </span>
    </>
  );
}

const PICTURE_CLASS = "relative w-full aspect-video rounded-1.5 overflow-hidden border cursor-pointer p-0 bg-black flex flex-col";

const sampleOf = (template: SongTemplate) => SONG_TEMPLATE_SAMPLES[template.label] ?? template.name;

function TemplateCard({ lumen, template, active, activeTintId, onPick, onOpen, className }: {
  lumen: UseLumen; template: SongTemplate; active: boolean; activeTintId?: string;
  onPick: (style: SongStyle) => void; onOpen: (tintId: string) => void; className: string;
}) {
  const [tintId, setTintId] = useState(activeTintId ?? template.tintId);
  const [hovered, setHovered] = useState(false);
  const style = songTemplateStyle(template, tintId);
  const look = lumen.allLooks.find((lookOption) => lookOption.id === style.lookId);
  const tints = templateTints(template);
  if (!look) return null;
  return (
    <div className={cx(className, "flex-col gap-1.5 min-w-0")}>
      <button
        onClick={() => onOpen(tintId)}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        aria-pressed={active}
        aria-label={"Template " + template.name}
        title={template.name + " · " + look.name}
        className={cx(PICTURE_CLASS, active ? "border-accent ring-2 ring-accent" : "border-border hover:border-accent")}
      >
        <TemplatePicture look={look} style={style} sample={sampleOf(template)} moving={hovered} />
      </button>
      <div className="flex items-center gap-2 min-w-0">
        <div className="flex-1 min-w-0 text-[12.5px] font-semibold truncate">{template.name}</div>
      </div>
      <div role="radiogroup" aria-label={template.name + " colors"} className="flex gap-1 overflow-hidden p-0.5 -m-0.5">
        {tints.map((tint) => (
          <button
            key={tint.id}
            role="radio"
            aria-checked={tint.id === tintId}
            aria-label={tint.name}
            title={tint.name}
            onClick={() => {
              setTintId(tint.id);
              if (active) onPick(songTemplateStyle(template, tint.id));
            }}
            className={cx(
              "w-3 h-3 flex-none rounded-full border-none p-0 cursor-pointer",
              tint.id === tintId ? "ring-2 ring-offset-1 ring-offset-panel ring-accent" : "ring-1 ring-white/15 hover:ring-white/50"
            )}
            style={{ background: `radial-gradient(circle at 35% 35%, ${tint.light}, ${tint.glow} 45%, ${tint.mid})` }}
          />
        ))}
      </div>
    </div>
  );
}

const fontName = (fontId: string) => LYRIC_FONTS.find((font) => font.id === fontId)?.name ?? fontId;

// What a template looks like, in words: its background and how its lyrics are drawn.
function describe(template: SongTemplate): string {
  const design = MOTION_DESIGNS.find((candidate) => candidate.id === template.designId)?.name ?? "Moving";
  const extras = [template.bold && "bold", template.italic && "italic", template.tinted && "in the background's color", template.outline > 0 && "outlined"].filter(Boolean);
  return design + " moving background, with lyrics in " + fontName(template.font) + (extras.length ? ", " + extras.join(", ") : "") + ".";
}

// A song template's preview: its moving background with sample lyrics, its colors, arrows to the other templates and a button that uses it.
function SongTemplatePreview({ lumen, templateId, tintId, onShow, onUse, onClose }: {
  lumen: UseLumen;
  templateId: string;
  tintId: string;
  onShow: (templateId: string, tintId?: string) => void;
  onUse: (style: SongStyle) => void;
  onClose: () => void;
}) {
  const index = Math.max(0, ALL_TEMPLATES.findIndex((candidate) => candidate.id === templateId));
  const template = ALL_TEMPLATES[index];
  const tints = templateTints(template);
  const lookOf = (style: SongStyle) => lumen.allLooks.find((lookOption) => lookOption.id === style.lookId) ?? lumen.sermonDefaultLook;
  const style = songTemplateStyle(template, tintId);
  const previous = ALL_TEMPLATES[index - 1];
  const next = ALL_TEMPLATES[index + 1];
  return (
    <TemplatePreviewFrame
      name={template.name}
      label={template.label}
      description={describe(template)}
      details={tints.length + " colors · " + (index + 1) + " of " + ALL_TEMPLATES.length + " templates"}
      useLabel="Use this template"
      onUse={() => onUse(style)}
      onPrevious={previous ? () => onShow(previous.id) : undefined}
      onNext={next ? () => onShow(next.id) : undefined}
      onClose={onClose}
    >
      <div className={cx(PICTURE_CLASS, "cursor-default border-border")} aria-label={template.name + " · " + lookOf(style).name}>
        <TemplatePicture look={lookOf(style)} style={style} sample={sampleOf(template)} moving textSize={44} />
      </div>
      <div role="radiogroup" aria-label="Colors" className="flex gap-2 overflow-x-auto pb-1">
        {tints.map((tint) => {
          const tintStyle = songTemplateStyle(template, tint.id);
          return (
            <button
              key={tint.id}
              role="radio"
              aria-checked={tint.id === tintId}
              aria-label={tint.name}
              onClick={() => onShow(template.id, tint.id)}
              className="w-28 flex-none flex flex-col gap-1 p-0 border-none bg-transparent cursor-pointer text-left"
            >
              <span className={cx(PICTURE_CLASS, "border-2", tint.id === tintId ? "border-accent" : "border-transparent hover:border-border2")}>
                <TemplatePicture look={lookOf(tintStyle)} style={tintStyle} sample={sampleOf(template)} moving={false} textSize={9} />
              </span>
              <span className={cx("text-[11.5px] truncate", tint.id === tintId ? "text-text" : "text-muted")}>{tint.name}</span>
            </button>
          );
        })}
      </div>
    </TemplatePreviewFrame>
  );
}

// The song templates under their labels; Lumen's own design comes first. A template opens a preview, whose button calls onPick.
export function SongTemplateGallery({ lumen, style, onPick }: { lumen: UseLumen; style: SongStyle | null; onPick: (style: SongStyle) => void }) {
  const active = songTemplateOf(style);
  const [preview, setPreview] = useState<{ templateId: string; tintId: string } | null>(null);
  // A template's own color, or the song's when it's the song's template.
  const showTemplate = (templateId: string, tintId?: string) => {
    const template = ALL_TEMPLATES.find((candidate) => candidate.id === templateId);
    if (!template) return;
    setPreview({ templateId, tintId: tintId ?? (active?.template.id === templateId ? active.tintId : template.tintId) });
  };
  const plainStyle = { ...SYSTEM_SONG_STYLE, lyricStyle: { ...SYSTEM_SONG_STYLE.lyricStyle, color: lumen.sermonTextColor } };
  return (
    <div className="flex-1 min-h-0 overflow-y-auto">
      <div className="max-w-[1180px] mx-auto p-[22px_28px_40px]">
        <div className="mb-5">
          <h2 className="m-0 text-[18px] font-semibold">Song templates</h2>
          <p className="m-0 mt-1 text-[12.5px] text-muted">
            Each one is a moving background with lyrics to match. Point at one to see it move, or click it for a closer look and its colors.
          </p>
        </div>
        <TemplateSections
          ariaLabel="Song templates"
          sections={SECTIONS}
          leading={(className) => (
            <div key="lumen" className={cx(className, "flex-col gap-1.5 min-w-0")}>
              <button
                onClick={() => onPick(SYSTEM_SONG_STYLE)}
                aria-pressed={!style}
                aria-label="Template Lumen"
                title="Lumen's own design: plain black slides (white in the light theme)"
                className={cx(PICTURE_CLASS, !style ? "border-accent ring-2 ring-accent" : "border-border hover:border-accent")}
              >
                <TemplatePicture look={lumen.sermonDefaultLook} style={plainStyle} sample="Lumen" moving={false} />
              </button>
              <div className="text-[12.5px] font-semibold truncate">Lumen</div>
              <div className="text-[11px] text-muted truncate">No background</div>
            </div>
          )}
          renderCard={(template, className) => (
            <TemplateCard
              key={template.id}
              lumen={lumen}
              template={template}
              active={active?.template.id === template.id}
              activeTintId={active?.template.id === template.id ? active.tintId : undefined}
              onPick={onPick}
              onOpen={(tintId) => showTemplate(template.id, tintId)}
              className={className}
            />
          )}
        />
      </div>
      {preview && (
        <SongTemplatePreview
          lumen={lumen}
          templateId={preview.templateId}
          tintId={preview.tintId}
          onShow={showTemplate}
          onUse={(picked) => { setPreview(null); onPick(picked); }}
          onClose={() => setPreview(null)}
        />
      )}
    </div>
  );
}
