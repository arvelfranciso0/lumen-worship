"use client";

import { cx } from "../cx";
import type { LookOption } from "../data";
import { LookBackground } from "../presentation/LookBackground";

// A background choice in a ribbon gallery (small) or its More menu (large); a null look is the default background.
export function BackgroundTile({ lookOption, active, onPick, size, defaultLook }: {
  lookOption: LookOption | null; active: boolean; onPick: () => void; size: "small" | "large"; defaultLook: LookOption;
}) {
  return (
    <button
      onClick={onPick}
      aria-pressed={active}
      aria-label={lookOption ? "Background " + lookOption.name : "Default background"}
      title={lookOption ? lookOption.name : "Default: " + defaultLook.name}
      className={cx(
        "relative flex-none aspect-video rounded-1 overflow-hidden border cursor-pointer p-0 bg-panel2",
        size === "small" ? "h-6 snap-start" : "w-full",
        active ? "border-accent ring-2 ring-accent" : "border-border hover:border-border2"
      )}
    >
      {lookOption ? <LookBackground look={lookOption} preview /> : (
        <>
          <LookBackground look={defaultLook} preview />
          <span className="relative text-[9.5px] text-[#888]">Default</span>
        </>
      )}
    </button>
  );
}
