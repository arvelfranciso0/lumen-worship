let holds = 0;
let waiters: (() => void)[] = [];

// Keeps the window open until the returned function is called, for work that mustn't be cut short.
export function holdClose(): () => void {
  holds += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    holds -= 1;
    if (holds > 0) return;
    const ready = waiters;
    waiters = [];
    ready.forEach((run) => run());
  };
}

export function isCloseHeld(): boolean {
  return holds > 0;
}

// Runs once nothing is holding the window open any more.
export function whenCloseReleased(run: () => void) {
  if (holds === 0) run();
  else waiters.push(run);
}
