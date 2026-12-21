"use client";

import { useEffect, useId, useMemo, useRef, type CSSProperties } from "react";
import { cx } from "../cx";
import { motionSvgOf, type MotionTint, type SvgMotionDesign } from "../media/motionBackgrounds";
import { runMotionFrames } from "./motionFrames";

// A moving SVG background on a live screen, stepped by hand so it never redraws at the screen's full refresh rate.
export function MotionSvgBackground({ design, tint, className, style }: {
  design: SvgMotionDesign; tint: MotionTint; className?: string; style?: CSSProperties;
}) {
  const holderRef = useRef<HTMLDivElement>(null);
  const idPrefix = useId().replace(/\W/g, "") + "-";
  const markup = useMemo(() => ({ __html: motionSvgOf(design, tint, idPrefix) }), [design, tint, idPrefix]);

  useEffect(() => {
    const svg = holderRef.current?.querySelector("svg");
    if (!svg) return;
    svg.pauseAnimations();
    return runMotionFrames((elapsedMs) => svg.setCurrentTime(elapsedMs / 1000));
  }, [markup]);

  return (
    <div
      ref={holderRef}
      aria-hidden
      className={cx(className, "overflow-hidden pointer-events-none select-none [&>svg]:block [&>svg]:w-full [&>svg]:h-full")}
      style={{ background: tint.deep, ...style }}
      dangerouslySetInnerHTML={markup}
    />
  );
}
