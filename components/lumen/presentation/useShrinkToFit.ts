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
    const fit = () => {
      apply(1);
      if (!enabled || frame.clientHeight === 0) return;
      const styles = getComputedStyle(frame);
      const paddingHeight = parseFloat(styles.paddingTop) + parseFloat(styles.paddingBottom);
      const paddingWidth = parseFloat(styles.paddingLeft) + parseFloat(styles.paddingRight);
      const overflows = () => (
        Math.max(content.offsetHeight, content.scrollHeight) > frame.clientHeight - paddingHeight + 1
        || content.scrollWidth > frame.clientWidth - paddingWidth + 1
      );
      if (!overflows()) return;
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
    // Refits only when the box's room really changes; the observer's first report is the size just fitted.
    let lastRoom = "";
    const observer = new ResizeObserver(([observed]) => {
      const room = observed.contentRect.width + "x" + observed.contentRect.height;
      if (lastRoom && room !== lastRoom) fit();
      lastRoom = room;
    });
    if (frame.parentElement) observer.observe(frame.parentElement);
    document.fonts?.addEventListener("loadingdone", fit);
    return () => {
      observer.disconnect();
      document.fonts?.removeEventListener("loadingdone", fit);
      apply(1);
    };
  }, [frameRef, contentRef, key, enabled]);
}
