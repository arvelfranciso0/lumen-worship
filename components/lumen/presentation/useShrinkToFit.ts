"use client";

import { useLayoutEffect, type RefObject } from "react";

// Smallest share of its own size a box's text shrinks to.
const MIN_TEXT_FIT = 0.3;
const FIT_SEARCH_STEPS = 7;

// Shrinks a box's text until it fits the box, never past the size it was given, as PowerPoint's Shrink text on overflow does.
// The frame is laid out 1/fit times bigger and scaled down by fit, so the words wrap as they would at the smaller size.
export function useShrinkToFit(frameRef: RefObject<HTMLElement | null>, contentRef: RefObject<HTMLElement | null>, key: unknown, enabled = true) {
  useLayoutEffect(() => {
    const frame = frameRef.current;
    const content = contentRef.current;
    if (!frame || !content) return;
    const apply = (fit: number) => {
      const size = fit >= 1 ? "" : 100 / fit + "%";
      frame.style.width = size;
      frame.style.height = size;
      frame.style.transform = fit >= 1 ? "" : "scale(" + fit + ")";
      frame.style.transformOrigin = fit >= 1 ? "" : "0 0";
    };
    const overflows = () => {
      const styles = getComputedStyle(frame);
      const roomHeight = frame.clientHeight - parseFloat(styles.paddingTop) - parseFloat(styles.paddingBottom);
      const roomWidth = frame.clientWidth - parseFloat(styles.paddingLeft) - parseFloat(styles.paddingRight);
      return Math.max(content.offsetHeight, content.scrollHeight) > roomHeight + 1 || content.scrollWidth > roomWidth + 1;
    };
    const fit = () => {
      apply(1);
      if (!enabled || frame.clientHeight === 0 || !overflows()) return;
      let fits = MIN_TEXT_FIT;
      let tooBig = 1;
      for (let step = 0; step < FIT_SEARCH_STEPS; step += 1) {
        const middle = (fits + tooBig) / 2;
        apply(middle);
        if (overflows()) tooBig = middle;
        else fits = middle;
      }
      apply(fits);
    };
    fit();
    const observer = new ResizeObserver(fit);
    if (frame.parentElement) observer.observe(frame.parentElement);
    document.fonts?.addEventListener("loadingdone", fit);
    return () => {
      observer.disconnect();
      document.fonts?.removeEventListener("loadingdone", fit);
      apply(1);
    };
  }, [frameRef, contentRef, key, enabled]);
}
