"use client";

import { cx } from "../cx";
import { InteractiveButton } from "../ui/Interactive";
import { PresentIcon, StopIcon } from "../ui/icons";

export const END_SERMON_TITLE = "Take the sermon off and go back to the lineup; the screen waits without words until Next";

// Ends only the sermon and carries on with the lineup it's part of; the show keeps running.
export function EndSermonButton({ onEnd }: { onEnd: () => void }) {
  return (
    <InteractiveButton
      onClick={onEnd}
      title={END_SERMON_TITLE}
      className="h-9 w-full flex items-center justify-center border border-accent bg-accent text-white p-0 cursor-pointer text-[12.5px] font-semibold transition-colors hover:brightness-110"
    >
      End Sermon
    </InteractiveButton>
  );
}

// Present (F5) before the show, Stop (Esc) during it.
export function PresentButton({
  isPresenting, startPresenting, stopPresenting, presentTitle = "Present (F5)",
}: {
  isPresenting: boolean; startPresenting: () => void; stopPresenting: () => void; presentTitle?: string;
}) {
  const buttonTitle = isPresenting ? "Stop presenting (Esc)" : presentTitle;

  return (
    <InteractiveButton
      data-tour="present"
      onClick={isPresenting ? stopPresenting : startPresenting}
      title={buttonTitle}
      aria-label={isPresenting ? "Stop presenting" : "Present"}
      className={cx(
        "h-9 w-full flex items-center justify-center gap-2 border p-0 cursor-pointer text-[12.5px] font-semibold transition-colors",
        isPresenting
          ? "border-border2 bg-transparent text-text hover:border-danger hover:text-danger"
          : "border-accent bg-accent text-white hover:brightness-110"
      )}
    >
      {isPresenting ? <StopIcon className="w-4 h-4" /> : <PresentIcon className="w-4 h-4" />}
      {isPresenting ? "Stop" : "Present"}
      <span className={cx("font-mono text-[10px] font-normal", isPresenting ? "text-faint" : "text-white/70")}>{isPresenting ? "Esc" : "F5"}</span>
    </InteractiveButton>
  );
}
