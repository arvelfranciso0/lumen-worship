"use client";

import { useContext, useEffect, useRef, useState } from "react";
import type { SlideTextBox } from "../data";
import { flipTransform } from "../presentation/SlideShapeLayer";
import { SlideImagesContext } from "../presentation/slideImages";
import { VideoControlBar } from "../presentation/VideoControlBar";

// PowerPoint's play bar inside the selected video on the canvas: plays it in place, with seeking and sound.
export function VideoBoxPlayer({ box }: { box: SlideTextBox }) {
  const media = useContext(SlideImagesContext)[box.image ?? ""];
  const videoRef = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(!(box.videoPlayback?.sound ?? true));
  const loop = box.videoPlayback?.loop ?? false;

  useEffect(() => {
    if (videoRef.current) videoRef.current.muted = muted;
  }, [muted]);

  if (!media?.video) return null;

  const togglePlay = () => {
    const video = videoRef.current;
    setStarted(true);
    if (!video) return;
    if (video.paused) video.play().catch(() => setPlaying(false));
    else video.pause();
  };

  const seek = (seconds: number) => {
    setStarted(true);
    setTime(seconds);
    if (videoRef.current) videoRef.current.currentTime = seconds;
  };

  return (
    <>
      <video
        ref={videoRef}
        src={media.url}
        poster={media.poster}
        loop={loop}
        muted={muted}
        playsInline
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
        onLoadedMetadata={(event) => setDuration(event.currentTarget.duration)}
        className="absolute inset-0 w-full h-full object-fill pointer-events-none"
        style={{ transform: flipTransform(box), opacity: started ? 1 : 0 }}
      />
      <VideoControlBar
        playing={playing}
        time={time}
        duration={duration}
        muted={muted}
        onTogglePlay={togglePlay}
        onSeek={seek}
        onToggleMute={() => setMuted(!muted)}
        soundTitle={muted ? "Sound off in this preview" : "Sound on in this preview"}
        className="absolute left-1/2 -translate-x-1/2 bottom-1.5 z-20 bg-black/80 text-white shadow-app"
        style={{ width: "max(100% - 12px, 240px)" }}
      />
    </>
  );
}
