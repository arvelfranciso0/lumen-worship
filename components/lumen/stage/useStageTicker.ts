"use client";

import { useEffect, useState } from "react";
import type { StageState } from "./stageSnapshot";
import { formatTimer, timerRemaining, timerTone } from "./stageTimer";

const formatClock = (now: number) => new Date(now).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

// The clock and countdown text for stage previews; ticks often only while the countdown runs.
export function useStageTicker(timer: StageState["timer"]) {
  const running = timer.endsAt !== null;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const firstTick = setTimeout(tick, 0);
    const interval = setInterval(tick, running ? 250 : 10_000);
    return () => { clearTimeout(firstTick); clearInterval(interval); };
  }, [running]);
  const remaining = timerRemaining(timer, now);
  return { clock: formatClock(now), timerText: formatTimer(remaining), timerTone: timerTone(remaining) };
}
