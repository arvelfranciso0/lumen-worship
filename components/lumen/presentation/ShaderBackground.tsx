"use client";

import { useEffect, useRef, useSyncExternalStore, type CSSProperties } from "react";
import type { ShaderSource } from "../media/shaderDesigns";
import type { MotionTint } from "../media/motionBackgrounds";
import {
  createShaderProgram, renderSizeOf, requestShaderStill, SHADER_START_SECONDS, shaderStillOf, subscribeShaderStills,
} from "./shaderRenderer";

// Frames closer together than this are skipped, so fast monitors still draw about 60 a second.
const MIN_FRAME_MS = 15;

type ShaderBackgroundProps = {
  lookId: string;
  source: ShaderSource;
  tint: MotionTint;
  // Shown while the picture isn't drawn, or when this computer can't draw it.
  fallback: string;
  // A still frame instead of the moving picture, for thumbnails and editors.
  preview?: boolean;
  className?: string;
  style?: CSSProperties;
};

// A moving background drawn by the graphics card.
export function ShaderBackground({ preview, ...props }: ShaderBackgroundProps) {
  return preview ? <ShaderStill {...props} /> : <ShaderCanvas {...props} />;
}

function ShaderStill({ lookId, source, tint, fallback, className, style }: Omit<ShaderBackgroundProps, "preview">) {
  const still = useSyncExternalStore(subscribeShaderStills, () => shaderStillOf(lookId), () => undefined);
  useEffect(() => requestShaderStill(lookId, source, tint), [lookId, source, tint]);
  const background = still ? `url("${still}") center / cover no-repeat, ${fallback}` : fallback;
  return <div className={className} style={{ background, ...style }} />;
}

function ShaderCanvas({ source, tint, fallback, className, style }: Omit<ShaderBackgroundProps, "preview" | "lookId">) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const gl = canvas?.getContext("webgl", { antialias: false, powerPreference: "high-performance" });
    if (!canvas || !gl) return;
    let program: ReturnType<typeof createShaderProgram>;
    try {
      program = createShaderProgram(gl, source);
    } catch (error) {
      console.error("[backgrounds] could not start a moving background:", error);
      return;
    }
    const startedAt = performance.now();
    let lastDrawnAt = -Infinity;
    let frame = window.requestAnimationFrame(function render(now) {
      frame = window.requestAnimationFrame(render);
      if (now - lastDrawnAt < MIN_FRAME_MS || gl.isContextLost()) return;
      lastDrawnAt = now;
      if (canvas.clientWidth === 0 || canvas.clientHeight === 0) return;
      const { width, height } = renderSizeOf(canvas.clientWidth, canvas.clientHeight, window.devicePixelRatio || 1, source.maxPixels);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      program.draw(SHADER_START_SECONDS + (now - startedAt) / 1000, width, height, tint);
    });
    return () => {
      window.cancelAnimationFrame(frame);
      program.dispose();
    };
  }, [source, tint]);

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
