// Moving backgrounds drift slowly, so this many frames a second look smooth and leave the computer free to share its screen.
const MOTION_FRAMES_PER_SECOND = 30;
const FRAME_MS = 1000 / MOTION_FRAMES_PER_SECOND;
// Screen refreshes arrive a little early or late; one this close counts as on time.
const FRAME_TOLERANCE_MS = 2;

export const isMotionFrameDue = (now: number, lastDrawnAt: number) => now - lastDrawnAt >= FRAME_MS - FRAME_TOLERANCE_MS;

// Calls draw with the milliseconds since the start, at the moving backgrounds' frame rate, until the returned stop is called.
export function runMotionFrames(draw: (elapsedMs: number) => void): () => void {
  const startedAt = performance.now();
  let lastDrawnAt = -Infinity;
  let frame = window.requestAnimationFrame(function step(now) {
    frame = window.requestAnimationFrame(step);
    if (!isMotionFrameDue(now, lastDrawnAt)) return;
    lastDrawnAt = now;
    draw(Math.max(0, now - startedAt));
  });
  return () => window.cancelAnimationFrame(frame);
}
