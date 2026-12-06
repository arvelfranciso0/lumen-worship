"use client";

import { useState } from "react";
import { cx } from "../cx";
import { getElectronRemote, type ElectronRemoteBridge, type RemotePairing } from "../electron-bridges/electronRemote";
import type { UseLumen } from "../useLumen";
import {
  BUTTON_CLASS, DANGER_BUTTON_CLASS, errorText, pairingDotClass, pairingStatusText, PermissionPicker, permissionSummary,
  PRIMARY_BUTTON_CLASS, QrCard, SECTION_TITLE_CLASS,
} from "./phoneParts";

type RunAction = (action: () => Promise<unknown>) => Promise<void>;

const INPUT_CLASS = "h-9 px-3 rounded-2.5 border border-border bg-panel2 text-[13px] outline-none focus:border-accent";

function NewPhonePanel({ lumen, electronRemote, run, busy }: {
  lumen: UseLumen; electronRemote: ElectronRemoteBridge; run: RunAction; busy: boolean;
}) {
  const { state, patch } = lumen;
  const [label, setLabel] = useState("");

  const generate = () => run(async () => {
    const pairing = await electronRemote.createPairing({ label, permissions: state.remotePermissions });
    setLabel("");
    patch({ phonesView: pairing.id });
  });

  return (
    <div className="flex flex-col gap-5 max-w-200">
      <section className="flex flex-col gap-3">
        <div className={SECTION_TITLE_CLASS}>1. What this phone can do</div>
        <PermissionPicker permissions={state.remotePermissions} onChange={(permissions) => patch({ remotePermissions: permissions })} />
      </section>
      <section className="flex flex-col gap-3">
        <div className={SECTION_TITLE_CLASS}>2. Name it</div>
        <div className="flex items-center gap-2 max-sm:flex-col max-sm:items-stretch">
          <input
            value={label}
            onChange={(changeEvent) => setLabel(changeEvent.target.value)}
            onKeyDown={(keyEvent) => { if (keyEvent.key === "Enter") generate(); }}
            maxLength={40}
            placeholder="Optional, e.g. Worship leader"
            className={cx(INPUT_CLASS, "flex-1")}
          />
          <button onClick={generate} disabled={busy} className={cx(PRIMARY_BUTTON_CLASS, "h-9")}>Generate QR code</button>
        </div>
      </section>
    </div>
  );
}

function PhonePanel({ pairing, electronRemote, run, busy, onDeleted }: {
  pairing: RemotePairing; electronRemote: ElectronRemoteBridge; run: RunAction; busy: boolean; onDeleted: () => void;
}) {
  const [name, setName] = useState(pairing.label);
  const rename = () => {
    if (name.trim() && name.trim() !== pairing.label) run(() => electronRemote.updatePairing(pairing.id, { label: name }));
    else setName(pairing.label);
  };

  return (
    <div className="flex flex-col gap-5 max-w-200">
      <div className="flex items-center gap-2 text-[12.5px] text-muted">
        <span className={cx("w-2 h-2 rounded-full flex-none", pairingDotClass(pairing))} />
        {pairingStatusText(pairing)}
        {pairing.deviceName && <span> · {pairing.deviceName}</span>}
        <span> · {permissionSummary(pairing.permissions)}</span>
      </div>

      {!pairing.claimed && <QrCard pairing={pairing} />}

      <section className="flex flex-col gap-2">
        <div className={SECTION_TITLE_CLASS}>Name</div>
        <input
          value={name}
          onChange={(changeEvent) => setName(changeEvent.target.value)}
          onBlur={rename}
          onKeyDown={(keyEvent) => { if (keyEvent.key === "Enter") keyEvent.currentTarget.blur(); }}
          maxLength={40}
          className={cx(INPUT_CLASS, "max-w-90")}
        />
      </section>

      <section className="flex flex-col gap-3">
        <div className={SECTION_TITLE_CLASS}>What this phone can do</div>
        <PermissionPicker
          permissions={pairing.permissions}
          disabled={busy}
          onChange={(permissions) => run(() => electronRemote.updatePairing(pairing.id, { permissions }))}
        />
      </section>

      <section className="flex flex-col gap-2">
        <div className={SECTION_TITLE_CLASS}>Actions</div>
        <div className="flex flex-wrap gap-2">
          {pairing.claimed && (
            <button
              onClick={() => run(() => electronRemote.setPaused(pairing.id, !pairing.paused))}
              disabled={busy}
              title={pairing.paused ? "Let this phone control Lumen again" : "Lock this phone's controls; it stays connected"}
              className={pairing.paused ? PRIMARY_BUTTON_CLASS : BUTTON_CLASS}
            >
              {pairing.paused ? "Resume" : "Pause"}
            </button>
          )}
          {pairing.claimed && (
            <button
              onClick={() => run(() => electronRemote.disconnectPairing(pairing.id))}
              disabled={busy}
              title="Log this phone out; the same QR code can be scanned again"
              className={BUTTON_CLASS}
            >
              Disconnect
            </button>
          )}
          <button
            onClick={() => run(async () => {
              await electronRemote.deletePairing(pairing.id);
              onDeleted();
            })}
            disabled={busy}
            title="Cancel this QR code for good"
            className={DANGER_BUTTON_CLASS}
          >
            Delete QR code
          </button>
        </div>
        <div className="text-[11.5px] text-faint leading-relaxed">
          Pause locks the phone but keeps it connected. Disconnect logs it out; it can scan the same code again.
          Delete cancels the code for good.
        </div>
      </section>
    </div>
  );
}

// Phones tab main area: make a new QR code, or manage one phone.
export function PhonesMain({ lumen }: { lumen: UseLumen }) {
  const { state, patch, remoteStatus } = lumen;
  const electronRemote = getElectronRemote();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!electronRemote) return null;

  const run: RunAction = async (action) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  };

  const pairing = remoteStatus.pairings.find((entry) => entry.id === state.phonesView) ?? null;
  const title = !remoteStatus.running ? "Phone remote" : pairing ? pairing.label : "New phone";
  const subtitle = !remoteStatus.running
    ? "Control Lumen from a phone on the same Wi-Fi. No app or internet needed."
    : pairing ? "Manage this phone." : "Choose what the phone can do, then scan the QR code with it.";

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-[16px_20px] flex flex-col gap-4">
      <div className="flex items-baseline gap-3">
        <h2 className="m-0 text-[16px] font-semibold tracking-[-0.02em] truncate">{title}</h2>
        <span className="text-[12.5px] text-muted">{subtitle}</span>
      </div>
      {error && (
        <div className="flex items-center gap-2 p-[9px_12px] rounded-2.5 border border-danger text-danger text-[12.5px]">
          <span className="flex-1">{error}</span>
          <button onClick={() => setError(null)} aria-label="Dismiss" className="border-none bg-transparent text-danger cursor-pointer">✕</button>
        </div>
      )}
      {!remoteStatus.running ? (
        <div className="flex flex-col items-start gap-3 p-4 rounded-xl border border-dashed border-border2 max-w-160">
          <div className="text-[13px] text-muted leading-relaxed">
            Turn on the phone remote to make QR codes. Each QR code works for one phone, with the permissions you choose.
            Everything is cleared when Lumen closes.
          </div>
          <button onClick={() => run(() => electronRemote.start())} disabled={busy} className={PRIMARY_BUTTON_CLASS}>
            Turn on phone remote
          </button>
        </div>
      ) : pairing ? (
        <PhonePanel
          key={pairing.id + pairing.label}
          pairing={pairing}
          electronRemote={electronRemote}
          run={run}
          busy={busy}
          onDeleted={() => patch({ phonesView: null })}
        />
      ) : (
        <NewPhonePanel lumen={lumen} electronRemote={electronRemote} run={run} busy={busy} />
      )}
    </div>
  );
}
