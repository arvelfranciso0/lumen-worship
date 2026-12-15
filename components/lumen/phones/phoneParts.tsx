"use client";

import { useState } from "react";
import { cx } from "../cx";
import {
  ALL_REMOTE_PERMISSIONS, ALWAYS_ON_REMOTE_PERMISSIONS, OPTIONAL_REMOTE_PERMISSION_OPTIONS, REMOTE_PERMISSION_OPTIONS,
  type RemotePairing, type RemotePermission,
} from "../electron-bridges/electronRemote";

export const SECTION_TITLE_CLASS = "text-[11px] font-semibold tracking-[.08em] uppercase text-faint";
export const BUTTON_CLASS =
  "h-8 px-3 rounded-2 border border-border bg-panel2 text-[12.5px] text-muted cursor-pointer transition-colors hover:text-text disabled:opacity-40 disabled:cursor-default";
export const PRIMARY_BUTTON_CLASS =
  "h-8 px-3.5 rounded-2 border-none bg-accent text-white text-[12.5px] font-semibold cursor-pointer hover:brightness-110 disabled:opacity-40 disabled:cursor-default";
export const DANGER_BUTTON_CLASS =
  "h-8 px-3 rounded-2 border border-danger bg-transparent text-danger text-[12.5px] font-semibold cursor-pointer hover:bg-danger hover:text-white disabled:opacity-40 disabled:cursor-default";

export function errorText(caught: unknown) {
  return caught instanceof Error ? caught.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, "") : "Something went wrong.";
}

export function pairingStatusText(pairing: RemotePairing) {
  if (pairing.paused) return "Paused";
  if (pairing.connected) return "Connected";
  return pairing.claimed ? "Offline — waiting to reconnect" : "Waiting for a scan";
}

export function pairingDotClass(pairing: RemotePairing) {
  return pairing.paused ? "bg-danger" : pairing.connected ? "bg-ok" : pairing.claimed ? "bg-warn" : "bg-border2";
}

export function permissionSummary(permissions: RemotePermission[]) {
  if (ALL_REMOTE_PERMISSIONS.every((permission) => permissions.includes(permission))) return "All";
  const optional = permissions.filter((permission) => !ALWAYS_ON_REMOTE_PERMISSIONS.includes(permission));
  return optional.map((permission) => REMOTE_PERMISSION_OPTIONS.find((option) => option.id === permission)?.label ?? permission).join(", ")
    || "Basic controls";
}

export function OnOffSwitch({ on, onToggle, label, title, disabled }: {
  on: boolean; onToggle: () => void; label: string; title?: string; disabled?: boolean;
}) {
  return (
    <button
      onClick={onToggle}
      disabled={disabled}
      role="switch"
      aria-checked={on}
      aria-label={label}
      title={title}
      className={cx(
        "w-10 h-6 flex-none rounded-5 border-none cursor-pointer p-0.75 flex disabled:opacity-40 disabled:cursor-default",
        on ? "justify-end bg-accent" : "justify-start bg-border2"
      )}
    >
      <span className="w-4.5 h-4.5 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,.3)]" />
    </button>
  );
}

// Checkbox grid of the optional remote permissions with an "All" toggle; Next/Previous is always included.
export function PermissionPicker({
  permissions, onChange, disabled,
}: {
  permissions: RemotePermission[];
  onChange: (permissions: RemotePermission[]) => void;
  disabled?: boolean;
}) {
  const optionalIds = OPTIONAL_REMOTE_PERMISSION_OPTIONS.map((option) => option.id);
  const allSelected = optionalIds.every((permission) => permissions.includes(permission));
  const withAlwaysOn = (chosen: RemotePermission[]) =>
    ALL_REMOTE_PERMISSIONS.filter((entry) => ALWAYS_ON_REMOTE_PERMISSIONS.includes(entry) || chosen.includes(entry));
  const toggle = (permission: RemotePermission) => {
    const next = permissions.includes(permission)
      ? permissions.filter((entry) => entry !== permission)
      : [...permissions, permission];
    onChange(withAlwaysOn(next));
  };

  return (
    <div className="flex flex-col gap-2">
      <label className="flex items-center gap-2 text-[13px] font-medium cursor-pointer">
        <input
          type="checkbox"
          checked={allSelected}
          disabled={disabled}
          onChange={() => onChange(withAlwaysOn(allSelected ? [] : optionalIds))}
          className="accent-(--accent) w-4 h-4"
        />
        All
      </label>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-1.5">
        {OPTIONAL_REMOTE_PERMISSION_OPTIONS.map((option) => (
          <label
            key={option.id}
            className={cx(
              "flex items-center gap-2 p-[7px_10px] rounded-2.5 border cursor-pointer text-[12.5px]",
              permissions.includes(option.id) ? "border-accent bg-accent-soft" : "border-border bg-panel2"
            )}
          >
            <input
              type="checkbox"
              checked={permissions.includes(option.id)}
              disabled={disabled}
              onChange={() => toggle(option.id)}
              className="accent-(--accent) w-4 h-4 flex-none"
            />
            <span className="font-medium">{option.label}</span>
            <span className="text-muted truncate">{option.hint}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

export function QrCard({ pairing }: { pairing: RemotePairing }) {
  const [copied, setCopied] = useState(false);
  if (!pairing.url || !pairing.qrDataUrl) {
    return (
      <div className="p-3 rounded-xl border border-border bg-panel2 text-[12.5px] text-muted">
        This computer isn&apos;t on a network. Connect to Wi-Fi or turn on Windows Mobile Hotspot.
      </div>
    );
  }
  const copy = () => {
    navigator.clipboard?.writeText(pairing.url ?? "").then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }).catch(() => {});
  };

  return (
    <div className="flex gap-4 items-center p-3 rounded-xl border border-border bg-panel2 max-sm:flex-col">
      {/* eslint-disable-next-line @next/next/no-img-element -- local data URL */}
      <img src={pairing.qrDataUrl} alt={"QR code for " + pairing.label} className="w-44 h-44 flex-none rounded-2 bg-white p-1.5" />
      <div className="min-w-0 flex flex-col gap-2">
        <div className="text-[14px] font-semibold">Scan with the phone camera</div>
        <div className="text-[12.5px] text-muted">
          Only one phone can use this code. It frees up again when that phone presses Stop or you disconnect it.
        </div>
        <div className="flex items-center gap-2 min-w-0">
          <code className="min-w-0 truncate text-[11px] text-faint">{pairing.url.replace(/#.*/, "")}</code>
          <button onClick={copy} className={BUTTON_CLASS}>{copied ? "Copied" : "Copy link"}</button>
        </div>
      </div>
    </div>
  );
}
