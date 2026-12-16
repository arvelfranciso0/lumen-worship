"use client";

import { useEffect, useState } from "react";

// Hours:minutes:seconds, or minutes:seconds under an hour.
function elapsedText(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const twoDigits = (value: number) => String(value).padStart(2, "0");
  return hours > 0 ? hours + ":" + twoDigits(minutes) + ":" + twoDigits(seconds) : minutes + ":" + twoDigits(seconds);
}

// The time of day, and while presenting how long the show has been running.
export function ServiceClock({ startedAt }: { startedAt: number | null }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let timer = 0;
    const schedule = () => {
      const current = Date.now();
      timer = window.setTimeout(() => { setNow(Date.now()); schedule(); }, startedAt !== null ? 1000 - (current % 1000) : 60000 - (current % 60000));
    };
    schedule();
    return () => window.clearTimeout(timer);
  }, [startedAt]);
  const time = new Date(now).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return (
    <span className="flex-none flex items-center gap-1.5 font-mono text-[11px] tabular-nums text-muted" title={startedAt ? "Time now · how long the show has been running" : "Time now"}>
      {time}
      {startedAt !== null && <span className="text-text">· {elapsedText(now - startedAt)}</span>}
    </span>
  );
}
