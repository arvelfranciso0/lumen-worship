"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  audienceVideoFrames, audienceVideoStatus, sameVideoStatus, statusAfterCommand, type VideoCommand, type VideoFrame, type VideoStatus,
} from "./audienceVideos";
import { VideoControlBar } from "./VideoControlBar";

const POLL_MS = 250;
const HIDE_AFTER_MS = 2500;
// The bar's own height before scaling, and the room kept around it, in pixels.
const BAR_HEIGHT = 32;
const GAP = 10;
// The narrowest a bar gets, on a video smaller than that.
const MIN_WIDTH = 260;

const sameFrames = (first: VideoFrame[], second: VideoFrame[]) =>
  first.length === second.length && first.every((frame, index) => {
    const other = second[index];
    return frame.id === other.id && frame.left === other.left && frame.top === other.top && frame.width === other.width && frame.height === other.height;
  });

// Places a video's bar inside its bottom edge, kept on the screen.
function barPlacement(frame: VideoFrame, scale: number): { outer: CSSProperties; innerWidth: number } {
  const height = BAR_HEIGHT * scale;
  const width = Math.min(Math.max(frame.width - GAP * 2, MIN_WIDTH * scale), window.innerWidth - GAP * 2);
  const left = Math.min(Math.max(frame.left + frame.width / 2 - width / 2, GAP), window.innerWidth - width - GAP);
  const top = Math.max(GAP, Math.min(frame.top + frame.height, window.innerHeight) - height - GAP);
  return { outer: { left, top, width }, innerWidth: width / scale };
}

// The topmost video under a point on the screen.
function videoAt(frames: VideoFrame[], pointX: number, pointY: number) {
  const hits = frames.filter((frame) => pointX >= frame.left && pointX <= frame.left + frame.width && pointY >= frame.top && pointY <= frame.top + frame.height);
  return hits.length > 0 ? hits[hits.length - 1].id : null;
}

const barUnder = (target: EventTarget | null) =>
  (target instanceof Element ? target.closest("[data-video-bar]")?.getAttribute("data-video-bar") ?? null : null);

// PowerPoint's slide-show video bars on an audience screen: each shows inside its video while the mouse moves over it,
// and hides on its own a moment later or at a click elsewhere.
export function AudienceVideoBar({ slideKey, onCommand }: { slideKey: string; onCommand: (command: VideoCommand) => void }) {
  const [status, setStatus] = useState<VideoStatus | null>(null);
  const [frames, setFrames] = useState<VideoFrame[]>([]);
  const [shownIds, setShownIds] = useState<string[]>([]);
  const latestFrames = useRef<VideoFrame[]>([]);

  useEffect(() => {
    const poll = window.setInterval(() => {
      const nextStatus = audienceVideoStatus(slideKey);
      setStatus((previous) => (sameVideoStatus(previous, nextStatus) ? previous : nextStatus));
      const nextFrames = audienceVideoFrames();
      latestFrames.current = nextFrames;
      setFrames((previous) => (sameFrames(previous, nextFrames) ? previous : nextFrames));
    }, POLL_MS);
    return () => window.clearInterval(poll);
  }, [slideKey]);

  useEffect(() => {
    const hideTimers = new Map<string, number>();
    // The bar the mouse is resting on, which stays up.
    let restingBar: string | null = null;
    const hide = (videoId: string) => {
      window.clearTimeout(hideTimers.get(videoId));
      hideTimers.delete(videoId);
      setShownIds((previous) => previous.filter((shownId) => shownId !== videoId));
    };
    const show = (videoId: string) => {
      const hideWhenIdle = () => {
        if (restingBar === videoId) hideTimers.set(videoId, window.setTimeout(hideWhenIdle, HIDE_AFTER_MS));
        else hide(videoId);
      };
      window.clearTimeout(hideTimers.get(videoId));
      hideTimers.set(videoId, window.setTimeout(hideWhenIdle, HIDE_AFTER_MS));
      setShownIds((previous) => (previous.includes(videoId) ? previous : [...previous, videoId]));
    };
    const onMove = (mouseEvent: MouseEvent) => {
      restingBar = barUnder(mouseEvent.target);
      const videoId = restingBar ?? videoAt(latestFrames.current, mouseEvent.clientX, mouseEvent.clientY);
      if (videoId) show(videoId);
    };
    const onDown = (mouseEvent: MouseEvent) => {
      const videoId = barUnder(mouseEvent.target) ?? videoAt(latestFrames.current, mouseEvent.clientX, mouseEvent.clientY);
      for (const shownId of [...hideTimers.keys()]) if (shownId !== videoId) hide(shownId);
      if (videoId) show(videoId);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mousedown", onDown);
      for (const timer of hideTimers.values()) window.clearTimeout(timer);
    };
  }, []);

  if (!status) return null;
  const send = (command: VideoCommand) => {
    onCommand(command);
    setStatus(statusAfterCommand(status, command));
  };
  // Larger on bigger screens, so it stays easy to hit.
  const scale = Math.min(1.6, Math.max(1, window.innerHeight / 800));
  return (
    <>
      {status.videos.map((video, videoIndex) => {
        const frame = frames.find((candidate) => candidate.id === video.id);
        if (!frame || !shownIds.includes(video.id)) return null;
        const { outer, innerWidth } = barPlacement(frame, scale);
        return (
          <div
            key={video.id}
            data-video-bar={video.id}
            role="group"
            aria-label={status.videos.length > 1 ? "Video " + (videoIndex + 1) : "Video"}
            className="fixed z-50"
            style={outer}
            // Keys keep driving the show instead of the seek bar or a focused button.
            onKeyDownCapture={(keyEvent) => keyEvent.preventDefault()}
          >
            <div style={{ width: innerWidth, zoom: scale }}>
              <VideoControlBar
                playing={video.playing}
                time={video.time}
                duration={video.duration}
                muted={video.muted}
                onTogglePlay={() => send({ action: video.playing ? "pause" : "play", videoId: video.id })}
                onSeek={(seconds) => send({ action: "seek", time: seconds, videoId: video.id })}
                onToggleMute={() => send({ action: video.muted ? "unmute" : "mute", videoId: video.id })}
                className="bg-black/75 text-white shadow-app backdrop-blur-sm"
              />
            </div>
          </div>
        );
      })}
    </>
  );
}
