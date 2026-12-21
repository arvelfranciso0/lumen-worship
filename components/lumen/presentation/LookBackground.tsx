"use client";

import { useContext, useEffect, useRef, useState, type CSSProperties } from "react";
import { cx } from "../cx";
import { isCustomBackground, startsAutomatically, type LookOption, type SlideFit, type VideoPlayback } from "../data";
import { framedMediaStyle, isDefaultFraming, useMediaAspect } from "./backgroundFraming";
import { BACKGROUND_VIDEO_ID, holdPaused, isHeldPaused, registerAudienceVideo } from "./audienceVideos";
import type { MediaSchedule } from "../sermons/slideAnimation";
import { SlideSoundContext } from "./slideImages";
import { motionPartsOf } from "../media/motionBackgrounds";
import { MotionSvgBackground } from "./MotionSvgBackground";
import { ShaderBackground } from "./ShaderBackground";

type LookBackgroundProps = {
  look: LookOption;
  black?: boolean;
  // True for any non-audience-facing surface; renders a video look's poster
  // frame instead of a live decode there.
  preview?: boolean;
  // Holds moving and looping backgrounds on one frame on a live screen (Performance mode); a slide's own video still plays.
  still?: boolean;
  className?: string;
  // A slide's own video settings; without them a video loops silently like any background.
  playback?: VideoPlayback;
  // Only the audience screen plays a video's sound.
  audible?: boolean;
  // Changes per slide, so a slide's video starts from the beginning each time it's shown.
  restartKey?: string;
  // Overrides the imported page's own slide size, e.g. while a sermon is being edited.
  slideFit?: SlideFit;
};

const SLIDE_FIT_CLASSES: Record<SlideFit, string> = { fit: "object-contain bg-black", fill: "object-cover", stretch: "object-fill" };

type MediaProps = Omit<LookBackgroundProps, "black" | "className" | "slideFit"> & { className?: string; style?: CSSProperties };

// Renders a Look: a builtin CSS gradient or moving background, an uploaded image, or an uploaded video.
export function LookBackground({ look, black, className, slideFit, ...mediaProps }: LookBackgroundProps) {
  if (black) return <div className={cx("absolute inset-0", className, "bg-black")} />;
  const fitClass = SLIDE_FIT_CLASSES[slideFit ?? ((isCustomBackground(look) && look.slideFit) || "fill")];
  const media = isDefaultFraming(look.framing)
    ? <LookMedia look={look} {...mediaProps} className={cx("absolute inset-0 w-full h-full", fitClass, className)} />
    : <FramedLook look={look} {...mediaProps} className={className} />;
  if (!look.dim) return media;
  return (
    <>
      {media}
      {/* Darkens a busy background so the words on top stay readable. */}
      <div className="absolute inset-0 bg-black pointer-events-none" style={{ opacity: look.dim }} />
    </>
  );
}

// A background with a saved size and position, clipped to the screen.
function FramedLook({ look, className, ...mediaProps }: MediaProps) {
  const aspect = useMediaAspect(look);
  const framing = look.framing!;
  return (
    <div className={cx("absolute inset-0 overflow-hidden bg-black", className)} style={{ containerType: "size" }}>
      <LookMedia
        look={look}
        {...mediaProps}
        style={framedMediaStyle(framing, aspect)}
        className={aspect ? "object-fill" : "object-cover"}
      />
    </div>
  );
}

function LookMedia({ look, preview, still = false, className, style, playback, audible, restartKey }: MediaProps) {
  const soundAllowed = useContext(SlideSoundContext);
  if (isCustomBackground(look)) {
    if (look.mediaType === "video") {
      // Preview spots show the captured poster, or a placeholder while it's not ready.
      if (preview) {
        return look.posterUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- runtime data URL, not a static asset next/image can optimize
          <img src={look.posterUrl} alt="" style={style} className={className} />
        ) : (
          <div
            title={look.name + " — video background, still frame not ready"}
            style={style}
            className={cx(className, "bg-[repeating-linear-gradient(45deg,#16161c_0_6px,#0b0b0e_6px_12px)] flex items-center justify-center")}
          >
            <span className="text-white/30 text-[10px] leading-none">▶</span>
          </div>
        );
      }
      if (still && !playback) return <HeldVideo src={look.url} style={style} className={className} />;
      return (
        <BackgroundVideo
          key={playback ? restartKey : undefined}
          src={look.url}
          loop={playback ? playback.loop : true}
          muted={!(audible && soundAllowed && playback?.sound)}
          audienceId={audible && playback ? BACKGROUND_VIDEO_ID : undefined}
          waitForPlay={!!audible && !startsAutomatically(playback, false)}
          style={style}
          className={className}
        />
      );
    }
    return <BackgroundImage key={look.url} src={look.url} style={style} className={className} />;
  }

  const motion = motionPartsOf(look.id);
  if (motion && !motion.design.shader && !preview && !still) {
    return <MotionSvgBackground design={motion.design} tint={motion.tint} className={className} style={style} />;
  }
  if (motion?.design.shader) {
    return (
      <ShaderBackground
        lookId={look.id} source={motion.design.shader} tint={motion.tint} fallback={look.css}
        preview={preview} still={still} className={className} style={style}
      />
    );
  }
  return <div className={className} style={{ background: (preview || still) && look.still ? look.still : look.css, ...style }} />;
}

// An uploaded picture; plain black takes its place when its file can't be loaded.
function BackgroundImage({ src, style, className }: { src: string; style?: CSSProperties; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <div style={style} className={cx(className, "bg-black")} />;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- runtime blob/custom-protocol URL, not a static asset next/image can optimize
    <img src={src} alt="" style={style} className={className} onError={() => setFailed(true)} />
  );
}

// How far into a video its held frame is, past any fade from black at the start.
const HELD_FRAME_SHARE = 1 / 3;

// A looping background held on one sharp frame.
function HeldVideo({ src, style, className }: { src: string; style?: CSSProperties; className?: string }) {
  return (
    <video
      src={src} muted playsInline preload="auto" style={style} className={className}
      onLoadedMetadata={(loadEvent) => {
        const video = loadEvent.currentTarget;
        if (Number.isFinite(video.duration)) video.currentTime = video.duration * HELD_FRAME_SHARE;
      }}
    />
  );
}

// How often a looping background checks that it's still playing.
const VIDEO_WATCH_MS = 2000;

// A background video; a looping one starts again by itself if it stops, stalls, or fails to load.
export function BackgroundVideo({ src, loop, muted, audienceId, schedule, waitForPlay = false, style, className }: {
  // audienceId: names a slide's own video on an audience screen, so the operator's live controls reach it.
  // schedule: when an animated box lets its video play; without it the video plays at once.
  // waitForPlay: shows the first frame until someone presses Play.
  src: string; loop: boolean; muted: boolean; audienceId?: string; schedule?: MediaSchedule; waitForPlay?: boolean;
  style?: CSSProperties; className?: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const shown = schedule?.shown ?? true;
  const startsInMs = schedule?.startsInMs ?? 0;
  const stopsInMs = schedule?.stopsInMs ?? null;
  const scheduleKey = shown + ":" + startsInMs + ":" + stopsInMs;
  // Which schedule's delayed start and end have passed.
  const [startedKey, setStartedKey] = useState<string | null>(null);
  const [stoppedKey, setStoppedKey] = useState<string | null>(null);
  // Playing now: shown, past its entrance's start, and not yet gone.
  const running = shown && (startsInMs === 0 || startedKey === scheduleKey) && stoppedKey !== scheduleKey;

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (!shown || waitForPlay) {
      video.pause();
      video.currentTime = 0;
      if (waitForPlay) holdPaused(video);
      if (!shown) return;
    }
    const start = () => {
      setStartedKey(scheduleKey);
      if (!waitForPlay) video.play().catch(() => {});
    };
    if (startsInMs === 0 && !waitForPlay) video.play().catch(() => {});
    const startTimer = startsInMs > 0 ? window.setTimeout(start, startsInMs) : 0;
    const stopTimer = stopsInMs !== null ? window.setTimeout(() => {
      setStoppedKey(scheduleKey);
      video.pause();
    }, stopsInMs) : 0;
    return () => {
      window.clearTimeout(startTimer);
      window.clearTimeout(stopTimer);
    };
  }, [shown, startsInMs, stopsInMs, scheduleKey, waitForPlay]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !audienceId || !running) return;
    return registerAudienceVideo(audienceId, video);
  }, [audienceId, running]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !loop || !running) return;
    const resume = () => { video.play().catch(() => {}); };
    const restart = () => { if (!isHeldPaused(video)) { video.currentTime = 0; resume(); } };
    let lastTime = -1;
    let stuckChecks = 0;
    const watch = window.setInterval(() => {
      if (isHeldPaused(video)) return;
      if (video.error) { video.load(); resume(); return; }
      if (video.ended) { restart(); return; }
      if (video.paused) { resume(); return; }
      stuckChecks = video.currentTime === lastTime ? stuckChecks + 1 : 0;
      lastTime = video.currentTime;
      if (stuckChecks >= 3) { stuckChecks = 0; video.load(); resume(); }
    }, VIDEO_WATCH_MS);
    video.addEventListener("ended", restart);
    return () => {
      window.clearInterval(watch);
      video.removeEventListener("ended", restart);
    };
  }, [loop, src, running]);

  return <video ref={videoRef} src={src} autoPlay={!schedule && !waitForPlay} preload="auto" loop={loop} muted={muted} playsInline style={style} className={className} />;
}
