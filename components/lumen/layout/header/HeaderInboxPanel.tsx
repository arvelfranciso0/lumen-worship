"use client";

import { useEffect, useState } from "react";
import { getElectronRemote, type RemoteSongSubmission } from "../../electron-bridges/electronRemote";
import { InboxSongModal } from "../../modals/InboxSongModal";
import { RemoteInbox } from "../../modals/RemoteInbox";
import { parseLyricsBlock } from "../../song/songImport";
import { InteractiveButton } from "../../ui/Interactive";
import { InboxIcon } from "../../ui/icons";
import type { UseLumen } from "../../useLumen";

// Inbox button with a count badge; its dropdown lists songs sent from phones for approval.
export function HeaderInboxPanel({ lumen }: { lumen: UseLumen }) {
  const { state, patch, remoteStatus, allSongs, addSong } = lumen;
  const electronRemote = getElectronRemote();
  const [busy, setBusy] = useState(false);
  const [viewingSubmissionId, setViewingSubmissionId] = useState<string | null>(null);
  const viewingSubmission = remoteStatus.inbox.find((submission) => submission.id === viewingSubmissionId) ?? null;
  const inboxCount = remoteStatus.inbox.length;
  const open = state.inboxOpen;
  const close = () => patch({ inboxOpen: false });

  // Escape closes the dropdown without reaching the app's stop-presenting shortcut.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (keyEvent: KeyboardEvent) => {
      if (keyEvent.key !== "Escape") return;
      keyEvent.stopPropagation();
      patch({ inboxOpen: false });
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open, patch]);

  const resolve = async (submissionId: string, accepted: boolean) => {
    if (!electronRemote) return;
    setBusy(true);
    try {
      await electronRemote.resolveSubmission(submissionId, accepted);
    } finally {
      setBusy(false);
    }
  };

  // Adds the song to the library without putting it on screen.
  const approve = async (submission: RemoteSongSubmission) => {
    addSong({
      title: submission.title, artist: submission.artist, key: "", bpm: "", cat: "Contemporary",
      tags: ["From phone"], ccli: "", sections: parseLyricsBlock(submission.lyrics),
    }, { goLive: false });
    await resolve(submission.id, true);
  };

  const isDuplicate = (submission: RemoteSongSubmission) =>
    allSongs.some((song) => song.title.trim().toLowerCase() === submission.title.toLowerCase());

  const label = inboxCount > 0 ? "Inbox — " + inboxCount + (inboxCount === 1 ? " song" : " songs") + " to review" : "Inbox";

  return (
    <div className="relative flex-none">
      <InteractiveButton
        onClick={() => patch({ inboxOpen: !open })}
        title={label}
        aria-label={label}
        aria-expanded={open}
        className="relative w-8 h-8 flex-none flex items-center justify-center border-none bg-transparent p-0 text-muted cursor-pointer transition-colors hover:text-text"
      >
        <InboxIcon className="w-5 h-5" />
        {inboxCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-accent text-white text-[9.5px] font-bold leading-4 text-center ring-2 ring-panel">
            {inboxCount}
          </span>
        )}
      </InteractiveButton>

      {open && (
        <>
          <div onClick={close} className="fixed inset-0 z-90" />
          <div
            onClick={(clickEvent) => clickEvent.stopPropagation()}
            className="absolute top-[calc(100%+10px)] right-0 z-100 w-100 max-w-[90vw] max-h-[70vh] flex flex-col rounded-2xl border border-border2 bg-panel shadow-app overflow-hidden"
          >
            <div className="flex-none p-[14px_16px_10px] border-b border-border">
              <div className="text-[15px] font-semibold tracking-[-0.01em]">Song inbox</div>
              <div className="text-[12px] text-muted mt-0.5">
                Songs sent from phones. Click one to see it; approving adds it to your library without putting it on screen.
              </div>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-3">
              {inboxCount > 0 ? (
                <RemoteInbox
                  submissions={remoteStatus.inbox}
                  isDuplicate={isDuplicate}
                  busy={busy}
                  onOpen={(submission) => { setViewingSubmissionId(submission.id); patch({ inboxOpen: false }); }}
                  onApprove={approve}
                  onDecline={(submission) => resolve(submission.id, false)}
                />
              ) : (
                <div className="p-[16px_8px] text-center text-[12.5px] text-muted leading-relaxed">
                  No songs waiting.
                  <br />
                  Phones with the <b className="text-text font-semibold">Add songs</b> permission can send songs here.
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {viewingSubmission && (
        <InboxSongModal
          submission={viewingSubmission}
          duplicate={isDuplicate(viewingSubmission)}
          busy={busy}
          onApprove={async () => { await approve(viewingSubmission); setViewingSubmissionId(null); }}
          onDecline={async () => { await resolve(viewingSubmission.id, false); setViewingSubmissionId(null); }}
          onClose={() => setViewingSubmissionId(null)}
        />
      )}
    </div>
  );
}
