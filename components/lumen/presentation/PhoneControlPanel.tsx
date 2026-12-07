"use client";

import { useState } from "react";
import { cx } from "../cx";
import { getElectronRemote, type RemoteControlAction, type RemoteStatus } from "../electron-bridges/electronRemote";
import { ApproveIcon, DeclineIcon, PresentIcon } from "../ui/icons";

const ICON_BUTTON_CLASS =
  "w-6 h-6 flex-none flex items-center justify-center border-none bg-transparent p-0 cursor-pointer transition-colors disabled:opacity-40";

// Laptop view of phones' take-over requests and the Up next queue.
export function PhoneControlPanel({ remoteStatus }: { remoteStatus: RemoteStatus }) {
  const electronRemote = getElectronRemote();
  const [busy, setBusy] = useState(false);
  const { upNext, request } = remoteStatus.control;

  if (!electronRemote || (!request && upNext.length === 0)) return null;

  const act = async (action: RemoteControlAction, itemId?: string, allow?: boolean) => {
    setBusy(true);
    try {
      await electronRemote.control(action, itemId, allow);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-1.5 mt-1.5">
      {request && (
        <div className="flex items-center gap-2 p-[7px_9px] rounded-2 border border-accent bg-accent-soft">
          <span className="text-[11.5px] text-text truncate flex-1 min-w-0">{request.label} asks for the screen</span>
          <button onClick={() => act("answer", undefined, true)} disabled={busy} title="Allow" aria-label="Allow take-over" className={cx(ICON_BUTTON_CLASS, "text-ok")}>
            <ApproveIcon className="w-4.5 h-4.5" />
          </button>
          <button onClick={() => act("answer", undefined, false)} disabled={busy} title="Deny" aria-label="Deny take-over" className={cx(ICON_BUTTON_CLASS, "text-muted hover:text-danger")}>
            <DeclineIcon className="w-4.5 h-4.5" />
          </button>
        </div>
      )}

      {upNext.length > 0 && (
        <>
          <div className="text-[10.5px] font-semibold tracking-[.06em] uppercase text-faint mt-1.5">Up next</div>
          {upNext.map((item) => (
            <div key={item.id} className="flex items-center gap-2 p-[7px_9px] rounded-2 border border-border bg-panel2">
              <span className="text-[11.5px] text-text truncate flex-1 min-w-0" title={item.description}>
                {item.description}
                <span className="text-muted"> · {item.fromLabel}</span>
              </span>
              <button onClick={() => act("take", item.id)} disabled={busy} title="Take: put it on screen now" aria-label={"Take " + item.description} className={cx(ICON_BUTTON_CLASS, "text-accent hover:text-text")}>
                <PresentIcon className="w-4 h-4" />
              </button>
              <button onClick={() => act("dismiss", item.id)} disabled={busy} title="Remove from Up next" aria-label={"Remove " + item.description} className={cx(ICON_BUTTON_CLASS, "text-muted hover:text-danger")}>
                <DeclineIcon className="w-4 h-4" />
              </button>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
