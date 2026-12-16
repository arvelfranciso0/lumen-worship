"use client";

import type { CSSProperties, ReactNode } from "react";
import { cx } from "../cx";
import { PICTURE_CLASS } from "../songWorkspace/TemplatePicture";

// A template preview's row of its colors, each a small picture with its name; heading names the row when other rows sit beside it.
export function ColorStrip({ choices, activeId, onPick, renderPicture, pictureStyle, heading }: {
  choices: { id: string; name: string }[];
  activeId: string;
  onPick: (choiceId: string) => void;
  renderPicture: (choiceId: string) => ReactNode;
  pictureStyle?: CSSProperties;
  heading?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5 min-w-0">
      {heading && <div className="text-[11px] font-semibold tracking-[.06em] uppercase text-faint">{heading}</div>}
      <div role="radiogroup" aria-label={heading ?? "Colors"} className="flex gap-2 overflow-x-auto pb-1">
        {choices.map(({ id, name }) => (
          <button
            key={id}
            role="radio"
            aria-checked={id === activeId}
            aria-label={name}
            onClick={() => onPick(id)}
            className="w-28 flex-none flex flex-col gap-1 p-0 border-none bg-transparent cursor-pointer text-left"
          >
            <span style={pictureStyle} className={cx(PICTURE_CLASS, "border-2", id === activeId ? "border-accent" : "border-transparent hover:border-border2")}>
              {renderPicture(id)}
            </span>
            <span className={cx("text-[11.5px] truncate", id === activeId ? "text-text" : "text-muted")}>{name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
