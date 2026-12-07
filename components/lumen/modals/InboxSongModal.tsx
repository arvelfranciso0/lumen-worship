"use client";

import { useEffect, useMemo } from "react";
import type { RemoteSongSubmission } from "../electron-bridges/electronRemote";
import { useBackdropClose } from "../hooks/useBackdropClose";
import { parseLyricsBlock } from "../song/songImport";
import { ApproveIcon, DeclineIcon } from "../ui/icons";

const ACTION_ICON_CLASS =
  "w-10 h-10 flex-none flex items-center justify-center border-none bg-transparent p-0 cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-default";

function timeAgo(timestamp: number): string {
  const minutes = Math.floor((Date.now() - timestamp) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return minutes + (minutes === 1 ? " minute ago" : " minutes ago");
  const hours = Math.floor(minutes / 60);
  return hours + (hours === 1 ? " hour ago" : " hours ago");
}

// Full details of a song sent from a phone, with approve and decline actions.
export function InboxSongModal({
  submission, duplicate, busy, onApprove, onDecline, onClose,
}: {
  submission: RemoteSongSubmission;
  duplicate: boolean;
  busy: boolean;
  onApprove: () => void;
  onDecline: () => void;
  onClose: () => void;
}) {
  const backdropProps = useBackdropClose(onClose);
  const sections = useMemo(() => parseLyricsBlock(submission.lyrics), [submission.lyrics]);

  // Escape closes the window without reaching the app's stop-presenting shortcut.
  useEffect(() => {
    const onKeyDown = (keyEvent: KeyboardEvent) => {
      if (keyEvent.key !== "Escape") return;
      keyEvent.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [onClose]);

  return (
    <div
      {...backdropProps}
      className="fixed inset-0 z-130 bg-[rgba(6,6,8,.6)] backdrop-blur-[6px] flex items-center justify-center"
    >
      <div
        role="dialog"
        aria-label={"Song from phone: " + submission.title}
        onClick={(clickEvent) => clickEvent.stopPropagation()}
        className="w-150 max-w-[92vw] max-h-[86vh] flex flex-col rounded-[18px] border border-border2 bg-panel shadow-app overflow-hidden animate-[fadeUp_.18s_ease_both]"
      >
        <div className="flex items-start gap-3 p-[18px_20px_14px] border-b border-border">
          <div className="flex-1 min-w-0">
            <div className="text-[11px] font-semibold tracking-[.08em] uppercase text-accent">Song from phone</div>
            <div className="text-[18px] font-semibold tracking-[-0.02em] mt-1 truncate">{submission.title}</div>
            <div className="text-[13px] text-muted mt-0.5 truncate">{submission.artist || "No artist"}</div>
            <div className="text-[12px] text-faint mt-1.5">
              From {submission.fromLabel}{submission.deviceName ? " (" + submission.deviceName + ")" : ""}
              {" · "}{sections.length} {sections.length === 1 ? "slide" : "slides"}
              {" · "}{timeAgo(submission.submittedAt)}
            </div>
            {duplicate && (
              <div className="text-[12px] text-warn mt-1.5">A song with this title is already in your library.</div>
            )}
          </div>
          <div className="flex items-center gap-1 flex-none">
            <button
              onClick={onApprove}
              disabled={busy}
              title="Approve: add to your library"
              aria-label="Approve song"
              className={ACTION_ICON_CLASS + " text-ok hover:brightness-125"}
            >
              <ApproveIcon className="w-7 h-7" />
            </button>
            <button
              onClick={onDecline}
              disabled={busy}
              title="Decline: don't add this song"
              aria-label="Decline song"
              className={ACTION_ICON_CLASS + " text-muted hover:text-danger"}
            >
              <DeclineIcon className="w-7 h-7" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-[16px_20px_20px] text-[14px] leading-relaxed whitespace-pre-wrap wrap-break-word">
          {submission.lyrics}
        </div>
      </div>
    </div>
  );
}
