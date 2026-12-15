"use client";

import { useLiveVideo } from "../hooks/useLiveVideo";
import type { VideoState } from "./audienceVideos";
import { VideoControlBar } from "./VideoControlBar";

// The live column's play bars, one for each video on screen: play, pause, seek and sound on the audience screens.
export function LiveVideoControls({ slideKey }: { slideKey: string }) {
  const { status, send } = useLiveVideo(slideKey);
  // A video still waiting for its entrance animation has no controls yet.
  if (status && status.videos.length === 0) return null;
  // Until the audience screen reports, one idle bar holds the place.
  const videos: (VideoState | null)[] = status ? status.videos : [null];
  const several = videos.length > 1;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between text-[10.5px] font-semibold uppercase tracking-wider text-faint">
        <span>{several ? "Videos on screen" : "Video on screen"}</span>
        {!status && <span className="normal-case tracking-normal font-normal">Waiting for the screen…</span>}
      </div>
      {videos.map((video, videoIndex) => {
        const playing = video?.playing ?? false;
        const muted = video?.muted ?? false;
        const videoId = video?.id;
        return (
          <div key={videoId ?? "waiting"} className="flex flex-col gap-0.5" role="group" aria-label={several ? "Video " + (videoIndex + 1) : "Video"}>
            {several && <span className="text-[10.5px] text-faint">Video {videoIndex + 1}</span>}
            <VideoControlBar
              playing={playing}
              time={video?.time ?? 0}
              duration={video?.duration ?? 0}
              muted={muted}
              onTogglePlay={() => send({ action: playing ? "pause" : "play", videoId })}
              onSeek={(seconds) => send({ action: "seek", time: seconds, videoId })}
              onToggleMute={() => send({ action: muted ? "unmute" : "mute", videoId })}
              soundTitle={muted ? "Sound is off on the audience screen" : "Sound is on on the audience screen"}
              className="border border-border bg-panel text-text"
            />
          </div>
        );
      })}
    </div>
  );
}
