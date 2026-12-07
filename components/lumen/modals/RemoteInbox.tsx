"use client";

import { cx } from "../cx";
import type { RemoteSongSubmission } from "../electron-bridges/electronRemote";
import { parseLyricsBlock } from "../song/songImport";
import { ApproveIcon, DeclineIcon } from "../ui/icons";

const ICON_BUTTON_CLASS =
  "w-7 h-7 flex-none flex items-center justify-center border-none bg-transparent p-0 cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-default";

// Songs sent from phones; clicking one opens its details.
export function RemoteInbox({
  submissions, isDuplicate, busy, onOpen, onApprove, onDecline,
}: {
  submissions: RemoteSongSubmission[];
  isDuplicate: (submission: RemoteSongSubmission) => boolean;
  busy: boolean;
  onOpen: (submission: RemoteSongSubmission) => void;
  onApprove: (submission: RemoteSongSubmission) => void;
  onDecline: (submission: RemoteSongSubmission) => void;
}) {
  return (
    <section className="flex flex-col gap-2">
      {submissions.map((submission) => {
        const slideCount = parseLyricsBlock(submission.lyrics).length;
        return (
          <div key={submission.id} className="flex items-center gap-2 p-[10px_12px] rounded-xl border border-accent bg-accent-soft">
            <button
              onClick={() => onOpen(submission)}
              title="View song details"
              className="flex-1 min-w-0 text-left border-none bg-transparent p-0 cursor-pointer"
            >
              <div className="text-[13px] font-semibold truncate">
                {submission.title}
                {submission.artist && <span className="font-normal text-muted"> · {submission.artist}</span>}
              </div>
              <div className="text-[11.5px] text-muted truncate">
                From {submission.fromLabel}{submission.deviceName ? " (" + submission.deviceName + ")" : ""}
                {" · "}{slideCount} {slideCount === 1 ? "slide" : "slides"}
                {isDuplicate(submission) && <span className="text-warn"> · Already in library</span>}
              </div>
            </button>
            <button
              onClick={() => onApprove(submission)}
              disabled={busy}
              title="Approve: add to your library"
              aria-label={"Approve " + submission.title}
              className={cx(ICON_BUTTON_CLASS, "text-ok hover:brightness-125")}
            >
              <ApproveIcon className="w-5 h-5" />
            </button>
            <button
              onClick={() => onDecline(submission)}
              disabled={busy}
              title="Decline: don't add this song"
              aria-label={"Decline " + submission.title}
              className={cx(ICON_BUTTON_CLASS, "text-muted hover:text-danger")}
            >
              <DeclineIcon className="w-5 h-5" />
            </button>
          </div>
        );
      })}
    </section>
  );
}
