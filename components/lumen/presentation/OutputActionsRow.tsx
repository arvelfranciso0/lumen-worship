"use client";

import { cx } from "../cx";
import { ScreenBlackIcon, ScreenBlankIcon } from "../ui/icons";

const ACTION_BUTTON_CLASS =
  "w-9 h-9 flex-none flex items-center justify-center border-none bg-transparent p-0 cursor-pointer transition-colors";

// Blank/Black/Present icon actions for the audience output.
export function OutputActionsRow({
  blank, black, onToggleBlank, onToggleBlack, presentButton,
}: {
  blank: boolean; black: boolean; onToggleBlank: () => void; onToggleBlack: () => void;
  presentButton: React.ReactNode;
}) {
  const blankTitle = blank ? "Show lyrics again" : "Blank (hide lyrics, keep background)";
  const blackTitle = black ? "Show output again" : "Black (black out the screen)";

  return (
    <div className="flex items-center justify-around flex-none mt-3 pt-3 border-t border-border" data-tour="transport">
      <button
        onClick={onToggleBlank}
        title={blankTitle}
        aria-label={blankTitle}
        aria-pressed={blank}
        className={cx(ACTION_BUTTON_CLASS, blank ? "text-accent" : "text-muted hover:text-text")}
      >
        <ScreenBlankIcon className="w-5 h-5" />
      </button>
      <button
        onClick={onToggleBlack}
        title={blackTitle}
        aria-label={blackTitle}
        aria-pressed={black}
        className={cx(ACTION_BUTTON_CLASS, black ? "text-accent" : "text-muted hover:text-text")}
      >
        <ScreenBlackIcon className="w-5 h-5" />
      </button>
      {presentButton}
    </div>
  );
}
