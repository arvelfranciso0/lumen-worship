"use client";

import { useRef, type InputHTMLAttributes } from "react";
import { cx } from "../cx";

type NumberFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  // Sizes the box in its row (width, flex); className styles the input itself.
  wrapperClassName?: string;
};

function StepButton({ direction, disabled, onStep }: { direction: "up" | "down"; disabled?: boolean; onStep: () => void }) {
  return (
    <button
      type="button"
      tabIndex={-1}
      disabled={disabled}
      aria-hidden="true"
      // Keeps the focus (and the caret) in the number box.
      onMouseDown={(mouseEvent) => mouseEvent.preventDefault()}
      onClick={onStep}
      className="flex-1 min-h-0 flex items-center justify-center border-none bg-transparent p-0 text-muted cursor-pointer hover:bg-raise hover:text-text disabled:opacity-40 disabled:cursor-default"
    >
      <svg viewBox="0 0 8 5" className={cx("w-2 h-1.25", direction === "down" && "rotate-180")} fill="currentColor">
        <path d="M4 0 8 5H0z" />
      </svg>
    </button>
  );
}

// A number box with the app's own up and down buttons in place of the browser's; arrow keys and the wheel work as usual.
export function NumberField({ wrapperClassName, className, disabled, ...inputProps }: NumberFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  // Steps like the browser's arrows (min, max and step apply), then tells React the value changed.
  const step = (direction: "up" | "down") => {
    const input = inputRef.current;
    if (!input || input.disabled) return;
    if (direction === "up") input.stepUp();
    else input.stepDown();
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.focus();
  };

  return (
    <span className={cx("relative inline-flex", wrapperClassName)}>
      <input ref={inputRef} type="number" disabled={disabled} {...inputProps} className={cx("w-full pr-5", className)} />
      <span className="absolute right-px inset-y-px w-4 flex flex-col border-l border-border">
        <StepButton direction="up" disabled={disabled} onStep={() => step("up")} />
        <StepButton direction="down" disabled={disabled} onStep={() => step("down")} />
      </span>
    </span>
  );
}
