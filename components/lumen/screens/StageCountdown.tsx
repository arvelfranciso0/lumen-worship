"use client";

import { useState } from "react";
import { cx } from "../cx";
import { NumberField } from "../ui/NumberField";
import { useStageTicker } from "../stage/useStageTicker";
import type { UseLumen } from "../useLumen";
import {
  adjustTimer, idleTimer, isTimerIdle, isTimerRunning, msUntilTimeOfDay, pauseTimer, startTimer, TIMER_TONE_COLORS,
  type StageTimer,
} from "../stage/stageTimer";

const PRESET_MINUTES = [1, 3, 5, 10, 20, 30];
const BUTTON_CLASS =
  "h-8 px-2.5 border border-border bg-panel2 text-[12px] text-muted cursor-pointer transition-colors hover:text-text disabled:opacity-40 disabled:cursor-default";
const FIELD_CLASS = "h-8 px-2 border border-border bg-panel2 text-[12.5px] text-text outline-none focus:border-accent";

// Starts, pauses and sets the countdown shown by every stage screen's Countdown piece.
export function StageCountdown({ timer, patch, hasCountdownPiece }: { timer: StageTimer; patch: UseLumen["patch"]; hasCountdownPiece: boolean }) {
  const { timerText, timerTone } = useStageTicker(timer);
  const [customMinutes, setCustomMinutes] = useState("");
  const [untilTime, setUntilTime] = useState("");
  const [untilError, setUntilError] = useState("");
  const running = isTimerRunning(timer);
  const idle = isTimerIdle(timer);

  const change = (update: (previous: StageTimer) => StageTimer) => {
    patch((previousState) => ({ stageTimer: update(previousState.stageTimer) }));
  };
  const setMinutes = (minutes: number) => {
    if (Number.isFinite(minutes) && minutes > 0) change(() => idleTimer(minutes * 60_000));
  };
  const countToTime = () => {
    const now = Date.now();
    const remaining = msUntilTimeOfDay(untilTime, now);
    if (remaining === null) {
      setUntilError(untilTime ? "That time has already passed today." : "Pick a time first.");
      return;
    }
    setUntilError("");
    change(() => startTimer(idleTimer(remaining), now));
  };

  return (
    <div className="flex flex-col gap-2" onKeyDown={(keyEvent) => keyEvent.stopPropagation()}>
      <div className="flex items-center gap-3 p-[8px_12px] border border-border bg-panel2">
        <span
          className="text-[26px] font-semibold leading-none tabular-nums tracking-[-0.01em]"
          style={{ color: timerTone === "normal" ? undefined : TIMER_TONE_COLORS[timerTone] }}
          aria-label="Countdown time left"
        >
          {timerText}
        </span>
        <span className="ml-auto text-[11px] text-faint">{running ? "Running" : idle ? "Ready" : "Paused"}</span>
      </div>

      <div className="flex gap-1.5">
        <button
          onClick={() => change((previous) => (isTimerRunning(previous) ? pauseTimer(previous, Date.now()) : startTimer(previous, Date.now())))}
          className={cx(BUTTON_CLASS, "flex-1 border-none bg-accent text-white font-semibold hover:text-white hover:brightness-110")}
        >
          {running ? "Pause" : idle ? "Start" : "Resume"}
        </button>
        <button onClick={() => change((previous) => idleTimer(previous.durationMs))} disabled={idle} className={BUTTON_CLASS}>
          Reset
        </button>
        <button onClick={() => change((previous) => adjustTimer(previous, -60_000))} title="One minute less" className={BUTTON_CLASS}>
          −1
        </button>
        <button onClick={() => change((previous) => adjustTimer(previous, 60_000))} title="One minute more" className={BUTTON_CLASS}>
          +1
        </button>
      </div>

      <div className="flex flex-wrap gap-1" role="group" aria-label="Countdown length">
        {PRESET_MINUTES.map((minutes) => (
          <button
            key={minutes}
            onClick={() => setMinutes(minutes)}
            aria-pressed={idle && timer.durationMs === minutes * 60_000}
            className={cx(
              "h-7 px-2.5 border text-[11.5px] cursor-pointer",
              idle && timer.durationMs === minutes * 60_000
                ? "border-accent bg-accent-soft text-accent font-semibold"
                : "border-border bg-transparent text-muted hover:text-text"
            )}
          >
            {minutes} min
          </button>
        ))}
      </div>

      <form
        className="flex items-center gap-1.5"
        onSubmit={(submitEvent) => { submitEvent.preventDefault(); setMinutes(Number(customMinutes)); }}
      >
        <NumberField
          min={1} max={600} inputMode="numeric"
          value={customMinutes}
          onChange={(changeEvent) => setCustomMinutes(changeEvent.target.value)}
          placeholder="Minutes"
          aria-label="Countdown minutes"
          wrapperClassName="w-0 flex-1"
          className={FIELD_CLASS}
        />
        <button type="submit" disabled={!(Number(customMinutes) > 0)} className={BUTTON_CLASS}>Set</button>
      </form>

      <form className="flex items-center gap-1.5" onSubmit={(submitEvent) => { submitEvent.preventDefault(); countToTime(); }}>
        <span className="text-[12px] text-muted">Until</span>
        <input
          type="time"
          value={untilTime}
          onChange={(changeEvent) => { setUntilTime(changeEvent.target.value); setUntilError(""); }}
          aria-label="Count down until"
          className={cx(FIELD_CLASS, "w-0 flex-1")}
        />
        <button type="submit" className={BUTTON_CLASS}>Start</button>
      </form>
      {untilError && <div className="text-[11.5px] text-danger">{untilError}</div>}

      {!hasCountdownPiece && (
        <div className="text-[11.5px] text-faint leading-normal">
          Add the Countdown piece to a stage screen to show it to the team.
        </div>
      )}
    </div>
  );
}

// Small readout beside the live output while a countdown is going; click to pause or resume.
export function CountdownChip({ timer, patch }: { timer: StageTimer; patch: UseLumen["patch"] }) {
  const { timerText, timerTone } = useStageTicker(timer);
  if (isTimerIdle(timer)) return null;
  const running = isTimerRunning(timer);
  return (
    <button
      onClick={() => patch((previousState) => ({
        stageTimer: running ? pauseTimer(previousState.stageTimer, Date.now()) : startTimer(previousState.stageTimer, Date.now()),
      }))}
      title={running ? "Stage countdown: click to pause" : "Stage countdown is paused: click to resume"}
      className={cx(
        "flex-none h-5.5 px-2 border border-border2 bg-panel2 font-mono text-[11px] font-semibold tabular-nums cursor-pointer hover:border-accent",
        !running && "opacity-60"
      )}
      style={{ color: timerTone === "normal" ? undefined : TIMER_TONE_COLORS[timerTone] }}
    >
      {running ? "⏱ " : "⏸ "}{timerText}
    </button>
  );
}
