"use client";

import { cx } from "../cx";
import { getElectronRemote } from "../electron-bridges/electronRemote";
import { PhoneControlPanel } from "../presentation/PhoneControlPanel";
import type { UseLumen } from "../useLumen";
import { OnOffSwitch, pairingDotClass, pairingStatusText, SECTION_TITLE_CLASS } from "./phoneParts";

// Phones tab sidebar: the on/off switch, every phone's QR code with its status, and the network choice.
export function PhonesSidebar({ lumen }: { lumen: UseLumen }) {
  const { state, patch, remoteStatus } = lumen;
  const electronRemote = getElectronRemote();
  if (!electronRemote) return null;
  const selectedPairingId = remoteStatus.pairings.some((pairing) => pairing.id === state.phonesView) ? state.phonesView : null;

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-[12px_14px] flex flex-col gap-6">
      <div className="flex items-center gap-2.5 p-[9px_10px] rounded-2.25 border border-border bg-panel2">
        <span className="flex-1 min-w-0">
          <span className="block text-[12.5px] font-medium">Phone remote</span>
          <span className="block text-[11px] text-muted">{remoteStatus.running ? "On — phones can connect" : "Off"}</span>
        </span>
        <OnOffSwitch
          on={remoteStatus.running}
          onToggle={() => (remoteStatus.running ? electronRemote.stop() : electronRemote.start()).catch(() => {})}
          label="Phone remote"
          title={remoteStatus.running ? "Turn off and disconnect every phone and stage screen on other devices" : "Turn on the phone remote"}
        />
      </div>

      {remoteStatus.running && (
        <section aria-label="Phones" className="flex flex-col gap-1">
          <div className={cx(SECTION_TITLE_CLASS, "pb-1")}>Phones</div>
          {remoteStatus.pairings.map((pairing) => {
            const selected = pairing.id === selectedPairingId;
            return (
              <button
                key={pairing.id}
                onClick={() => patch({ phonesView: pairing.id })}
                aria-current={selected ? "true" : undefined}
                className={cx(
                  "w-full flex items-center gap-2.5 p-[7px_10px] rounded-2.25 border text-left cursor-pointer transition-colors",
                  selected ? "border-accent bg-accent-soft" : "border-transparent bg-transparent hover:bg-panel2"
                )}
              >
                <span className={cx("w-1.75 h-1.75 rounded-full flex-none", pairingDotClass(pairing))} />
                <span className="flex-1 min-w-0">
                  <span className="block text-[13px] font-medium truncate">
                    {pairing.label}
                    {pairing.deviceName && <span className="font-normal text-muted"> · {pairing.deviceName}</span>}
                  </span>
                  <span className="block text-[11.5px] text-muted truncate">{pairingStatusText(pairing)}</span>
                </span>
              </button>
            );
          })}
          <button
            onClick={() => patch({ phonesView: null })}
            aria-current={selectedPairingId === null ? "true" : undefined}
            className={cx(
              "h-8 px-3 mt-1 rounded-2 border border-dashed text-[12px] text-left cursor-pointer",
              selectedPairingId === null ? "border-accent text-text bg-accent-soft" : "border-border2 bg-transparent text-muted hover:text-text hover:border-accent"
            )}
          >
            + New QR code
          </button>
          {remoteStatus.pairings.some((pairing) => pairing.claimed) && <PhoneControlPanel remoteStatus={remoteStatus} />}
        </section>
      )}

      {remoteStatus.running && remoteStatus.addresses.length > 1 && (
        <section aria-label="Network" className="flex flex-col gap-1.5">
          <div className={SECTION_TITLE_CLASS}>Network</div>
          <select
            value={remoteStatus.address ?? ""}
            onChange={(changeEvent) => electronRemote.setAddress(changeEvent.target.value).catch(() => {})}
            className="h-8 px-2 rounded-2 border border-border bg-panel2 text-[12px] text-text"
          >
            {remoteStatus.addresses.map((entry) => (
              <option key={entry.address} value={entry.address}>{entry.adapterName} — {entry.address}</option>
            ))}
          </select>
        </section>
      )}

      <div className="text-[11.5px] text-faint leading-relaxed px-1">
        The phone and this computer must be on the same Wi-Fi (or the phone connected to this computer&apos;s Mobile Hotspot).
        If Windows Firewall asks, allow Lumen on private networks.
      </div>
    </div>
  );
}
