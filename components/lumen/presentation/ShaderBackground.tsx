"use client";

import { useEffect, useRef, useSyncExternalStore, type CSSProperties } from "react";
import type { ShaderSource } from "../media/shaderDesigns";
import type { MotionTint } from "../media/motionBackgrounds";
import {
  createShaderProgram, renderSizeOf, requestShaderStill, SHADER_START_SECONDS, shaderStillOf, subscribeShaderStills,
  type ShaderProgram,
} from "./shaderRenderer";
import { runMotionFrames } from "./motionFrames";

type ShaderBackgroundProps = {
  lookId: string;
  source: ShaderSource;
  tint: MotionTint;
  // Shown while the picture isn't drawn, or when this computer can't draw it.
  fallback: string;
  // A still frame instead of the moving picture, for thumbnails and editors.
  preview?: boolean;
  // Draws one sharp frame on a live screen and holds it.
  still?: boolean;
  className?: string;
  style?: CSSProperties;
};

// A moving background drawn by the graphics card.
export function ShaderBackground({ preview, ...props }: ShaderBackgroundProps) {
  return preview ? <ShaderStill {...props} /> : <ShaderCanvas {...props} />;
}

function ShaderStill({ lookId, source, tint, fallback, className, style }: Omit<ShaderBackgroundProps, "preview" | "still">) {
  const still = useSyncExternalStore(subscribeShaderStills, () => shaderStillOf(lookId), () => undefined);
  useEffect(() => requestShaderStill(lookId, source, tint), [lookId, source, tint]);
  const background = still ? `url("${still}") center / cover no-repeat, ${fallback}` : fallback;
  return <div className={className} style={{ background, ...style }} />;
}

function ShaderCanvas({ source, tint, fallback, still = false, className, style }: Omit<ShaderBackgroundProps, "preview" | "lookId">) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const gl = canvas?.getContext("webgl", { antialias: false, powerPreference: "high-performance" });
    if (!canvas || !gl) return;
    let program: ShaderProgram | null = null;
    let drawn = false;
    const start = () => {
      drawn = false;
      try {
        program = createShaderProgram(gl, source);
      } catch (error) {
        program = null;
        console.error("[backgrounds] could not start a moving background:", error);
      }
    };
    // The graphics card can drop its work when a screen is connected or its driver restarts; this picks the drawing up again.
    const handleLost = (lostEvent: Event) => {
      lostEvent.preventDefault();
      program = null;
    };
    canvas.addEventListener("webglcontextlost", handleLost);
    canvas.addEventListener("webglcontextrestored", start);
    start();
    const stopFrames = runMotionFrames((elapsedMs) => {
      if (!program || gl.isContextLost() || canvas.clientWidth === 0 || canvas.clientHeight === 0) return;
      const { width, height } = renderSizeOf(canvas.clientWidth, canvas.clientHeight, window.devicePixelRatio || 1, source.maxPixels);
      const resized = canvas.width !== width || canvas.height !== height;
      if (still && drawn && !resized) return;
      if (resized) {
        canvas.width = width;
        canvas.height = height;
      }
      program.draw(SHADER_START_SECONDS + (still ? 0 : elapsedMs / 1000), width, height, tint);
      drawn = true;
    });
    return () => {
      stopFrames();
      canvas.removeEventListener("webglcontextlost", handleLost);
      canvas.removeEventListener("webglcontextrestored", start);
      program?.dispose();
    };
  }, [source, tint, still]);

  // Gives the graphics context back on unmount instead of waiting for it to be collected.
  useEffect(() => {
    const canvas = canvasRef.current;
    return () => {
      canvas?.getContext("webgl")?.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, []);

  // The fallback shows through until the first frame is drawn, and if the drawing stops.
  return <canvas ref={canvasRef} className={className} style={{ background: fallback, ...style }} />;
}
