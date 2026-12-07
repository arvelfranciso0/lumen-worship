"use client";

import { InteractiveButton } from "../ui/Interactive";
import { useBackdropClose } from "../hooks/useBackdropClose";
import { useEscapeToClose } from "../hooks/useEscapeToClose";

// Shared frame for the lineup export and import dialogs.
export function LineupTransferDialog({
  title, subtitle, error, busy = false, confirmLabel, confirmDisabled, onConfirm, onClose, children,
}: {
  title: string;
  subtitle: string;
  error: string;
  busy?: boolean;
  // Left out when there is nothing to confirm, e.g. an unreadable file.
  confirmLabel?: string;
  confirmDisabled?: boolean;
  onConfirm?: () => void;
  onClose: () => void;
  children?: React.ReactNode;
}) {
  const close = () => { if (!busy) onClose(); };
  const backdropProps = useBackdropClose(close);
  useEscapeToClose(true, close);

  return (
    <div
      {...backdropProps}
      className="fixed inset-0 z-140 bg-[rgba(6,6,8,.6)] backdrop-blur-[6px] flex items-center justify-center"
    >
      <div
        role="dialog"
        aria-label={title}
        onClick={(clickEvent) => clickEvent.stopPropagation()}
        className="w-105 max-w-[92vw] max-h-[86vh] flex flex-col rounded-4 border border-border2 bg-panel shadow-app overflow-hidden animate-[fadeUp_.18s_ease_both]"
      >
        <div className="flex-none p-[18px_20px_14px] border-b border-border">
          <div className="text-[15px] font-semibold tracking-[-0.02em]">{title}</div>
          <div className="text-[12.5px] text-muted mt-0.75 wrap-anywhere">{subtitle}</div>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto p-[16px_20px] flex flex-col gap-4">
          {children}
          {error && <div role="alert" className="text-[12.5px] text-danger leading-normal">{error}</div>}
        </div>
        <div className="flex-none flex justify-end gap-2.25 p-[14px_20px] border-t border-border bg-panel2">
          <InteractiveButton
            onClick={close}
            disabled={busy}
            className="h-9 px-3.5 rounded-2.25 border border-border bg-panel text-[13px] text-muted cursor-pointer hover:text-text disabled:opacity-40"
          >
            {confirmLabel ? "Cancel" : "Close"}
          </InteractiveButton>
          {confirmLabel && (
            <button
              onClick={onConfirm}
              disabled={busy || confirmDisabled}
              className="h-9 px-4 rounded-2.25 border-none bg-accent text-white text-[13px] font-semibold disabled:opacity-40 not-disabled:cursor-pointer"
            >
              {confirmLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// A checkbox or radio button with a label and an optional line of explanation.
export function TransferOption({
  type, name, checked, disabled, label, description, onChange,
}: {
  type: "checkbox" | "radio";
  name?: string;
  checked: boolean;
  disabled?: boolean;
  label: string;
  description?: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex items-start gap-2.5 cursor-pointer">
      <input
        type={type}
        name={name}
        checked={checked}
        disabled={disabled}
        onChange={(changeEvent) => onChange(changeEvent.target.checked)}
        className="mt-0.5 w-4 h-4 flex-none accent-accent cursor-pointer"
      />
      <span className="min-w-0">
        <span className="block text-[13px] text-text wrap-anywhere">{label}</span>
        {description && <span className="block text-[12px] text-muted mt-0.5 leading-normal">{description}</span>}
      </span>
    </label>
  );
}

export function countLabel(count: number, noun: string) {
  return count + " " + noun + (count === 1 ? "" : "s");
}
