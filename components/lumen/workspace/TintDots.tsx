"use client";

import { cx } from "../cx";
import type { MotionTint } from "../media/motionBackgrounds";

export type TintChoice = { id: string; tint: MotionTint };

// The round color dots under a template card, one per color it comes in.
export function TintDots({ label, choices, activeId, onPick }: {
  label: string; choices: TintChoice[]; activeId: string; onPick: (choiceId: string) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label + " colors"} className="flex gap-1 overflow-hidden p-0.5 -m-0.5">
      {choices.map(({ id, tint }) => (
        <button
          key={id}
          role="radio"
          aria-checked={id === activeId}
          aria-label={tint.name}
          title={tint.name}
          onClick={() => onPick(id)}
          className={cx(
            "w-3 h-3 flex-none rounded-full border-none p-0 cursor-pointer",
            id === activeId ? "ring-2 ring-offset-1 ring-offset-panel ring-accent" : "ring-1 ring-white/15 hover:ring-white/50"
          )}
          style={{ background: `radial-gradient(circle at 35% 35%, ${tint.light}, ${tint.glow} 45%, ${tint.mid})` }}
        />
      ))}
    </div>
  );
}
