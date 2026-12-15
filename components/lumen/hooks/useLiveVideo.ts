"use client";

import { useCallback, useEffect, useState } from "react";
import { getElectronDisplay } from "../electron-bridges/electronDisplay";
import {
  audienceVideoStatus, runVideoCommand, sameVideoStatus, statusAfterCommand, type VideoCommand, type VideoStatus,
} from "../presentation/audienceVideos";

const LOCAL_POLL_MS = 250;

// Plays, pauses, seeks or mutes a slide video on every audience screen: the output windows and the browser's full-screen show.
export function sendLiveVideoCommand(command: VideoCommand) {
  getElectronDisplay()?.sendVideoCommand?.(command);
  runVideoCommand(command);
}

// The live slide's videos as the audience sees them, and commands to play, pause, seek or mute each; slideKey is null without a video.
export function useLiveVideo(slideKey: string | null) {
  const [status, setStatus] = useState<VideoStatus | null>(null);

  useEffect(() => {
    if (!slideKey) return;
    const electronDisplay = getElectronDisplay();
    const unsubscribe = electronDisplay?.onVideoStatus?.((reported) => {
      if (reported.slideKey === slideKey) setStatus(reported);
    });
    // The browser's full-screen show plays in this window, so its videos are read directly; an empty list here
    // only counts once this window has shown one, so it never hides an output window's report.
    let localShown = false;
    const poll = window.setInterval(() => {
      const local = audienceVideoStatus(slideKey);
      if (local.videos.length === 0 && !localShown) return;
      localShown = local.videos.length > 0;
      setStatus((previous) => (sameVideoStatus(previous, local) ? previous : local));
    }, LOCAL_POLL_MS);
    return () => {
      unsubscribe?.();
      window.clearInterval(poll);
    };
  }, [slideKey]);

  const send = useCallback((command: VideoCommand) => {
    sendLiveVideoCommand(command);
    // Shows the change at once; the next report confirms it.
    setStatus((previous) => (previous ? statusAfterCommand(previous, command) : previous));
  }, []);

  return { status: status && status.slideKey === slideKey ? status : null, send };
}
