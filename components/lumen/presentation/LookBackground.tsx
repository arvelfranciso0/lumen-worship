"use client";

import type { CSSProperties } from "react";
import { cx } from "../cx";
import { isCustomBackground, type LookOption } from "../data";
import { framedMediaStyle, isDefaultFraming, useMediaAspect } from "./backgroundFraming";

type LookBackgroundProps = {
  look: LookOption;
  black?: boolean;
  // True for any non-audience-facing surface; renders a video look's poster
  // frame instead of a live decode there.
  preview?: boolean;
  className?: string;
};

// Renders a Look: a builtin CSS gradient, an uploaded image, or an uploaded video.
export function LookBackground({ look, black, preview, className }: LookBackgroundProps) {
  if (black) return <div className={cx("absolute inset-0", className, "bg-black")} />;
  const media = isDefaultFraming(look.framing)
    ? <LookMedia look={look} preview={preview} className={cx("absolute inset-0 w-full h-full object-cover", className)} />
    : <FramedLook look={look} preview={preview} className={className} />;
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
function FramedLook({ look, preview, className }: { look: LookOption; preview?: boolean; className?: string }) {
  const aspect = useMediaAspect(look);
  const framing = look.framing!;
  return (
    <div className={cx("absolute inset-0 overflow-hidden bg-black", className)} style={{ containerType: "size" }}>
      <LookMedia
        look={look}
        preview={preview}
        style={framedMediaStyle(framing, aspect)}
        className={aspect ? "object-fill" : "object-cover"}
      />
    </div>
  );
}

function LookMedia({ look, preview, className, style }: { look: LookOption; preview?: boolean; className?: string; style?: CSSProperties }) {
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
      return <video src={look.url} autoPlay loop muted playsInline style={style} className={className} />;
    }
    return (
      // eslint-disable-next-line @next/next/no-img-element -- runtime blob/custom-protocol URL, not a static asset next/image can optimize
      <img src={look.url} alt="" style={style} className={className} />
    );
  }

  return <div className={className} style={{ background: look.css, ...style }} />;
}
