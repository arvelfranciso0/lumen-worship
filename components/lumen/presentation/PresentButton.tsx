"use client";

import { cx } from "../cx";
import { InteractiveButton } from "../ui/Interactive";
import { PresentIcon, StopIcon } from "../ui/icons";

// Present/Stop-presenting icon control, showing the starting countdown when active.
export function PresentButton({
  isPresenting, presentCountdown, startPresenting, stopPresenting,
}: {
  isPresenting: boolean; presentCountdown: number | null; startPresenting: () => void; stopPresenting: () => void;
}) {
  const isPresentCounting = presentCountdown !== null;
  const isActive = isPresenting || isPresentCounting;
  const buttonTitle = isPresentCounting ? "Cancel countdown" : isPresenting ? "Stop presenting" : "Present (F5)";

  return (
    <InteractiveButton
      data-tour="present"
      onClick={isActive ? stopPresenting : startPresenting}
      title={buttonTitle}
      aria-label={buttonTitle}
      className={cx(
        "w-9 h-9 flex-none flex items-center justify-center border-none bg-transparent p-0 cursor-pointer transition-colors",
        isActive ? "text-muted hover:text-text" : "text-accent hover:brightness-125"
      )}
    >
      {isPresentCounting ? (
        <span
          key={presentCountdown}
          className="font-mono text-[17px] font-bold inline-block text-accent animate-[lumenPresentTick_.7s_ease]"
        >
          {presentCountdown}
        </span>
      ) : isPresenting ? (
        <StopIcon className="w-5 h-5" />
      ) : (
        <PresentIcon className="w-6 h-6" />
      )}
    </InteractiveButton>
  );
}
