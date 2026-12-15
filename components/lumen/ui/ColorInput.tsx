"use client";

import { useCallback, useEffect, useRef, useState, type InputHTMLAttributes } from "react";

// How often a color being dragged in the picker is passed on.
const PASS_ON_EVERY_MS = 120;

type ColorInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "onChange"> & {
  value: string;
  onChange: (color: string) => void;
};

// A color input that shows the picked color at once but passes it on at most every 120 ms while the picker is dragged,
// and the last one when the picker closes, so dragging doesn't redraw the whole app on every step.
export function ColorInput({ value, onChange, onBlur, ...inputProps }: ColorInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  // The color being dragged, shown until it has been passed on.
  const [draft, setDraft] = useState<string | null>(null);
  const pendingRef = useRef<string | null>(null);
  const timerRef = useRef<number | null>(null);
  const onChangeRef = useRef(onChange);
  useEffect(() => { onChangeRef.current = onChange; }, [onChange]);

  const passOn = useCallback(() => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    const pending = pendingRef.current;
    pendingRef.current = null;
    if (pending !== null) onChangeRef.current(pending);
  }, []);

  // Passes on the last color when the picker closes (the native change event) and when the input goes away.
  useEffect(() => {
    const input = inputRef.current;
    const finish = () => { passOn(); setDraft(null); };
    input?.addEventListener("change", finish);
    return () => {
      input?.removeEventListener("change", finish);
      passOn();
    };
  }, [passOn]);

  return (
    <input
      {...inputProps}
      ref={inputRef}
      type="color"
      value={draft ?? value}
      onChange={(changeEvent) => {
        const color = changeEvent.target.value;
        setDraft(color);
        pendingRef.current = color;
        if (timerRef.current === null) timerRef.current = window.setTimeout(passOn, PASS_ON_EVERY_MS);
      }}
      onBlur={(focusEvent) => {
        passOn();
        setDraft(null);
        onBlur?.(focusEvent);
      }}
    />
  );
}
