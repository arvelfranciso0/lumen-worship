"use client";

import { cx } from "../cx";
import { InteractiveButton } from "../ui/Interactive";
import { PresentIcon, StopIcon } from "../ui/icons";

// Present/Stop-presenting icon control.
export function PresentButton({
  isPresenting, startPresenting, stopPresenting, presentTitle = "Present (F5)",
}: {
  isPresenting: boolean; startPresenting: () => void; stopPresenting: () => void; presentTitle?: string;
}) {
  const buttonTitle = isPresenting ? "Stop presenting" : presentTitle;

  return (
    <InteractiveButton
      data-tour="present"
      onClick={isPresenting ? stopPresenting : startPresenting}
      title={buttonTitle}
      aria-label={buttonTitle}
      className={cx(
        "w-9 h-9 flex-none flex items-center justify-center border-none bg-transparent p-0 cursor-pointer transition-colors",
        isPresenting ? "text-muted hover:text-text" : "text-accent hover:brightness-125"
      )}
    >
      {isPresenting ? (
        <StopIcon className="w-5 h-5" />
      ) : (
        <PresentIcon className="w-6 h-6" />
      )}
    </InteractiveButton>
  );
}
