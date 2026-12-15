"use client";

import type { CSSProperties, PointerEvent } from "react";
import { cx } from "../cx";

export const formatVideoTime = (seconds: number) => {
  const whole = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  return Math.floor(whole / 60) + ":" + String(whole % 60).padStart(2, "0");
};

const stopDrag = (pointerEvent: PointerEvent) => pointerEvent.stopPropagation();

// A video's play bar: play/pause, a seek bar, the time and sound; used on the editor's canvas and in the live column.
export function VideoControlBar({ playing, time, duration, muted, onTogglePlay, onSeek, onToggleMute, soundTitle, className, style }: {
  playing: boolean;
  time: number;
  duration: number;
  muted: boolean;
  onTogglePlay: () => void;
  onSeek: (seconds: number) => void;
  onToggleMute: () => void;
  soundTitle?: string;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div
      onPointerDown={stopDrag}
      onDoubleClick={(mouseEvent) => mouseEvent.stopPropagation()}
      className={cx("flex items-center gap-2 h-8 px-2 rounded-md text-[11px] cursor-default", className)}
      style={style}
    >
      <button
        onClick={onTogglePlay}
        aria-label={playing ? "Pause video" : "Play video"}
        title={playing ? "Pause" : "Play"}
        className="w-6 h-6 flex-none flex items-center justify-center rounded border-none bg-transparent text-current cursor-pointer hover:bg-current/15"
      >
        <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor" aria-hidden="true">
          {playing ? <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" /> : <path d="M8 5.5v13l10.5-6.5z" />}
        </svg>
      </button>
      <input
        type="range"
        min={0}
        max={duration || 0}
        step={0.05}
        value={Math.min(time, duration || 0)}
        disabled={!duration}
        onChange={(changeEvent) => onSeek(Number(changeEvent.target.value))}
        aria-label="Video position"
        className="flex-1 min-w-0 accent-[var(--accent)]"
      />
      <span className="flex-none font-mono tabular-nums">{formatVideoTime(time)} / {formatVideoTime(duration)}</span>
      <button
        onClick={onToggleMute}
        aria-label={muted ? "Turn sound on" : "Mute"}
        title={soundTitle ?? (muted ? "Sound off" : "Sound on")}
        className="w-6 h-6 flex-none flex items-center justify-center rounded border-none bg-transparent text-current cursor-pointer hover:bg-current/15"
      >
        <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor" />
          {muted ? <path d="M17 9l5 6M22 9l-5 6" /> : <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />}
        </svg>
      </button>
    </div>
  );
}
