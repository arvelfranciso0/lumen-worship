// Slide position, progress percentage, and label for the progress bar.
export function getProgressInfo(idx: number, slideCount: number) {
  const position = Math.min(Math.max(idx + 1, 1), Math.max(slideCount, 1));
  const progressPct = slideCount ? Math.round((position / slideCount) * 100) : 0;
  const progressLabel = slideCount ? position + " of " + slideCount : "";
  return { position, progressPct, progressLabel };
}
