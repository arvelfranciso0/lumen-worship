// The countdown shown on stage screens; times are milliseconds on the operator's clock.
export type StageTimer = {
  durationMs: number;
  // When it reaches zero while running; null while paused or not started.
  endsAt: number | null;
  remainingMs: number;
};

export type TimerTone = "normal" | "warning" | "over";

export const DEFAULT_TIMER_MS = 5 * 60_000;
export const TIMER_WARNING_MS = 60_000;
const MAX_TIMER_MS = 24 * 60 * 60_000;

export function idleTimer(durationMs: number): StageTimer {
  const clamped = Math.min(Math.max(Math.round(durationMs), 0), MAX_TIMER_MS);
  return { durationMs: clamped, endsAt: null, remainingMs: clamped };
}

export const isTimerRunning = (timer: StageTimer) => timer.endsAt !== null;

export const isTimerIdle = (timer: StageTimer) => timer.endsAt === null && timer.remainingMs === timer.durationMs;

// Time left; below zero once it has run over.
export function timerRemaining(timer: Pick<StageTimer, "endsAt" | "remainingMs">, now: number): number {
  return timer.endsAt === null ? timer.remainingMs : timer.endsAt - now;
}

export function startTimer(timer: StageTimer, now: number): StageTimer {
  return isTimerRunning(timer) ? timer : { ...timer, endsAt: now + timer.remainingMs };
}

export function pauseTimer(timer: StageTimer, now: number): StageTimer {
  return timer.endsAt === null ? timer : { ...timer, endsAt: null, remainingMs: timer.endsAt - now };
}

export function adjustTimer(timer: StageTimer, deltaMs: number): StageTimer {
  return timer.endsAt === null
    ? { ...timer, remainingMs: timer.remainingMs + deltaMs }
    : { ...timer, endsAt: timer.endsAt + deltaMs };
}

// "4:05", "1:02:00", and "-0:12" once over time.
export function formatTimer(remainingMs: number): string {
  const over = remainingMs < 0;
  // Counting down shows 0:01 until it really is zero; counting up shows whole seconds passed.
  const totalSeconds = over ? Math.floor(-remainingMs / 1000) : Math.ceil(remainingMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  const text = hours > 0 ? hours + ":" + String(minutes).padStart(2, "0") + ":" + seconds : minutes + ":" + seconds;
  return over && totalSeconds > 0 ? "-" + text : text;
}

export function timerTone(remainingMs: number): TimerTone {
  if (remainingMs <= 0) return "over";
  return remainingMs <= TIMER_WARNING_MS ? "warning" : "normal";
}

export const TIMER_TONE_COLORS: Record<Exclude<TimerTone, "normal">, string> = { warning: "#facc15", over: "#f87171" };

// Milliseconds from now until a time of day such as "10:30" today, or null if it has passed.
export function msUntilTimeOfDay(timeOfDay: string, now: number): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeOfDay.trim());
  if (!match) return null;
  const target = new Date(now);
  target.setHours(Number(match[1]), Number(match[2]), 0, 0);
  const difference = target.getTime() - now;
  return difference > 0 ? difference : null;
}
