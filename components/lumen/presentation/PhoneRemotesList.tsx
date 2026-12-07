"use client";

import { cx } from "../cx";
import { InteractiveButton } from "../ui/Interactive";
import { PhoneRemoteIcon } from "../ui/icons";
import type { RemoteStatus } from "../electron-bridges/electronRemote";
import { PhoneControlPanel } from "./PhoneControlPanel";

const MANAGE_BUTTON_CLASS =
  "mt-1.75 w-full h-6.5 rounded-1.75 border border-border bg-transparent text-accent text-[11px] cursor-pointer hover:bg-panel2";

// While the phone remote is on, lists the phones using it and any songs waiting in the Inbox.
export function PhoneRemotesList({
  remoteStatus, onManagePhones, onOpenInbox,
}: {
  remoteStatus: RemoteStatus; onManagePhones: () => void; onOpenInbox: () => void;
}) {
  if (!remoteStatus.running) return null;
  const phones = remoteStatus.pairings.filter((pairing) => pairing.claimed);
  return (
    <div className="flex-none pt-2.5 mt-0.5 border-t border-border">
      <div className="text-[10.5px] font-semibold tracking-[.06em] uppercase text-faint mb-1.75">Phone remotes</div>
      {phones.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          {phones.map((phone) => (
            <div key={phone.id} className="flex items-center gap-2 p-[7px_9px] rounded-2 border border-border bg-panel2">
              <PhoneRemoteIcon className="w-4 h-4 flex-none text-muted" />
              <span className={cx("w-1.5 h-1.5 rounded-full flex-none", phone.paused ? "bg-danger" : phone.connected ? "bg-ok" : "bg-warn")} />
              <span className="text-[11.5px] text-text truncate flex-1 min-w-0">
                {phone.label}
                {phone.deviceName && <span className="text-muted"> · {phone.deviceName}</span>}
              </span>
              <span className="font-mono text-[10.5px] text-muted whitespace-nowrap flex-none">
                {phone.paused ? "PAUSED" : phone.connected ? "ONLINE" : "OFFLINE"}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-[11.5px] text-faint p-[7px_9px] rounded-2 border border-dashed border-border">No phones connected</div>
      )}
      {phones.length > 0 && <PhoneControlPanel remoteStatus={remoteStatus} />}
      {remoteStatus.inbox.length > 0 && (
        <InteractiveButton
          onClick={onOpenInbox}
          className="mt-1.5 w-full p-[7px_9px] rounded-2 border border-accent bg-accent-soft text-accent text-[11.5px] font-semibold text-left cursor-pointer"
        >
          {remoteStatus.inbox.length} {remoteStatus.inbox.length === 1 ? "song" : "songs"} waiting in Inbox — review
        </InteractiveButton>
      )}
      <InteractiveButton onClick={onManagePhones} className={MANAGE_BUTTON_CLASS}>
        Manage phones…
      </InteractiveButton>
    </div>
  );
}
