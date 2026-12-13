"use client";

import type { CSSProperties } from "react";
import { cx } from "../cx";
import { isCustomBackground, type LookOption, type SlideFit, type VideoPlayback } from "../data";
import { framedMediaStyle, isDefaultFraming, useMediaAspect } from "./backgroundFraming";

type LookBackgroundProps = {
  look: LookOption;
  black?: boolean;
  // True for any non-audience-facing surface; renders a video look's poster
  // frame instead of a live decode there.
  preview?: boolean;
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

// Renders a Look: a builtin CSS gradient, an uploaded image, or an uploaded video.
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

function LookMedia({ look, preview, className, style, playback, audible, restartKey }: MediaProps) {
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
      return (
        <video
          key={playback ? restartKey : undefined}
          src={look.url}
          autoPlay
          loop={playback ? playback.loop : true}
          muted={!(audible && playback?.sound)}
          playsInline
          style={style}
          className={className}
        />
      );
    }
    return (
      // eslint-disable-next-line @next/next/no-img-element -- runtime blob/custom-protocol URL, not a static asset next/image can optimize
      <img src={look.url} alt="" style={style} className={className} />
    );
  }

  return <div className={className} style={{ background: look.css, ...style }} />;
}
